import { create } from 'zustand'
import { deleteTrack, getAllTracks, type Track } from './db'
import { importFiles, type ImportResult } from './importFiles'
import { refreshStorage } from './appStatus'
import { useQueue } from './queue'
import { currentTrackId, type QueueState } from './queueModel'
import { getPlaybackPosition, setPlaybackPosition } from './playbackClock'
import { resolveNext, resolvePrev, type NextResolution, type PlaybackContext } from './playbackModel'

export type RepeatMode = 'off' | 'all' | 'one'

export interface Notice {
  kind: 'error' | 'warning' | 'info'
  message: string
}

interface PlayerState {
  tracks: Track[]
  currentId: string | null
  playing: boolean
  shuffle: boolean
  repeat: RepeatMode
  importing: { done: number; total: number } | null
  notice: Notice | null
  /** Id lagu yang gagal diputar dalam rangkaian error saat ini (mencegah retry tanpa akhir). */
  failedIds: string[]
  /** Riwayat putar (id), terakhir = lagu aktif. Dipakai Previous saat Shuffle aktif. */
  history: string[]
  /** Shuffle: id yang sudah diputar pada siklus acak ini. */
  cycle: string[]
  /** Naik 1 setiap lagu aktif harus diulang dari awal (Previous >3 dtk, Repeat One, antrean 1 lagu). */
  restartCount: number

  load: () => Promise<void>
  add: (files: FileList | File[]) => Promise<void>
  remove: (id: string) => Promise<void>
  /** Putar lagu dari library: antrean diganti dengan urutan library saat ini, mulai dari lagu ini. */
  play: (id: string) => void
  /** Putar daftar lagu tertentu (mis. playlist atau library yang sudah diurutkan/difilter) sebagai antrean baru. */
  playList: (ids: readonly string[], startId?: string) => void
  /** Putar item antrean pada posisi tertentu tanpa mengubah antrean. */
  playQueueItem: (position: number) => void
  setPlaying: (v: boolean) => void
  /** Lagu selesai sendiri (natural end). Diabaikan jika id bukan lagu aktif. */
  trackEnded: (id: string) => void
  next: (auto?: boolean) => void
  prev: () => void
  toggleShuffle: () => void
  cycleRepeat: () => void
  playbackError: (message: string) => void
  markPlayable: () => void
  dismissNotice: () => void
}

function errorText(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}

/** Ringkas hasil import menjadi pesan untuk pengguna. null jika semuanya mulus. */
export function summarizeImport(r: ImportResult): Notice | null {
  const added = r.imported.length
  if (r.quotaExceeded) {
    const unsaved = r.failed.length + r.notProcessed
    return {
      kind: 'error',
      message: `Storage is full: ${added} saved, ${unsaved} not saved. Remove some tracks or free up device space, then try again.`,
    }
  }
  const parts: string[] = []
  if (r.failed.length) {
    const names = r.failed.slice(0, 3).map((f) => f.name).join(', ')
    const more = r.failed.length > 3 ? `, and ${r.failed.length - 3} more` : ''
    parts.push(`${added} added, ${r.failed.length} couldn't be saved: ${names}${more}. Try adding them again.`)
  }
  if (r.ignored) parts.push(`${r.ignored} ${r.ignored === 1 ? 'file was' : 'files were'} skipped because ${r.ignored === 1 ? 'it isn’t a' : 'they aren’t'} supported audio ${r.ignored === 1 ? 'file' : 'files'}.`)
  if (!parts.length) return null
  return { kind: r.failed.length ? 'error' : 'warning', message: parts.join(' ') }
}

const HISTORY_LIMIT = 200

// Perubahan antrean yang dilakukan player sendiri tidak boleh dianggap "perubahan dari luar" oleh sinkronisasi di bawah.
let internalQueueChange = false
function withInternalQueueChange<T>(fn: () => T): T {
  internalQueueChange = true
  try {
    return fn()
  } finally {
    internalQueueChange = false
  }
}

const queueSnapshot = (): QueueState => {
  const q = useQueue.getState()
  return { trackIds: q.trackIds, index: q.index }
}

const availableIds = (tracks: Track[], exclude: readonly string[] = []) => {
  const ids = new Set(tracks.map((t) => t.id))
  for (const id of exclude) ids.delete(id)
  return ids
}

const pushHistory = (history: string[], id: string) =>
  (history[history.length - 1] === id ? history : [...history, id]).slice(-HISTORY_LIMIT)

export const usePlayer = create<PlayerState>((set, get) => {
  const context = (): PlaybackContext => {
    const s = get()
    return { queue: queueSnapshot(), repeat: s.repeat, shuffle: s.shuffle, available: availableIds(s.tracks), cycle: s.cycle, history: s.history }
  }

  /** Pindah ke item antrean (menyelaraskan antrean, lagu aktif, riwayat, dan siklus acak sekaligus). */
  const goTo = (index: number, opts: { newCycle?: boolean; historyLength?: number } = {}) => {
    const id = useQueue.getState().trackIds[index]
    if (id === undefined) return
    withInternalQueueChange(() => useQueue.getState().selectIndex(index))
    const s = get()
    const history =
      opts.historyLength != null ? s.history.slice(0, opts.historyLength) : pushHistory(s.history, id)
    const cycle = opts.newCycle ? [id] : s.cycle.includes(id) ? s.cycle : [...s.cycle, id]
    setPlaybackPosition(0)
    set({
      currentId: id,
      playing: true,
      history,
      cycle,
      restartCount: s.currentId === id ? s.restartCount + 1 : s.restartCount,
    })
  }

  const restartCurrent = () => {
    setPlaybackPosition(0)
    set((s) => ({ playing: true, restartCount: s.restartCount + 1 }))
  }

  const applyNext = (r: NextResolution) => {
    if (r.kind === 'go') return goTo(r.index, { newCycle: r.newCycle })
    if (r.kind === 'replay') return restartCurrent()
    if (r.reason === 'unavailable') {
      set({ playing: false, notice: { kind: 'warning', message: 'None of the tracks in the queue are available.' } })
    } else {
      set({ playing: false }) // antrean kosong, atau antrean habis (Repeat Off)
    }
  }

  /** Belum ada lagu termuat tetapi antrean punya lagu aktif (mis. setelah hapus lagu): mulai dari situ. */
  const startFromQueue = () => {
    const q = queueSnapshot()
    if (q.index == null) return false
    const id = q.trackIds[q.index]
    if (!id || !availableIds(get().tracks).has(id)) return false
    goTo(q.index, { newCycle: true })
    return true
  }

  return {

  tracks: [],
  currentId: null,
  playing: false,
  shuffle: false,
  repeat: 'off',
  importing: null,
  notice: null,
  failedIds: [],
  history: [],
  cycle: [],
  restartCount: 0,

  load: async () => {
    try {
      set({ tracks: await getAllTracks() })
    } catch (e) {
      set({ notice: { kind: 'error', message: `Couldn't load your library: ${errorText(e)}. Try reloading the page.` } })
    }
  },

  add: async (files) => {
    if (get().importing) return
    set({ importing: { done: 0, total: 0 }, notice: null })
    try {
      const result = await importFiles(files, (done, total) => set({ importing: { done, total } }))
      set({ notice: summarizeImport(result) })
    } catch (e) {
      set({ notice: { kind: 'error', message: `Import failed: ${errorText(e)}` } })
    } finally {
      // Apa pun hasilnya: sinkronkan UI dengan isi database dan kembalikan status ke normal.
      try {
        set({ tracks: await getAllTracks() })
      } catch (e) {
        set({ notice: { kind: 'error', message: `Couldn't refresh your library: ${errorText(e)}. Reload the page.` } })
      }
      set({ importing: null })
      void refreshStorage()
    }
  },

  remove: async (id) => {
    // Hapus dari database lebih dulu. State pemutaran baru diubah setelah penghapusan terbukti berhasil,
    // supaya kegagalan IndexedDB tidak menghentikan lagu yang masih tersimpan.
    let deleted = false
    try {
      await deleteTrack(id)
      deleted = true
    } catch (e) {
      set({ notice: { kind: 'error', message: `Couldn't remove the track: ${errorText(e)}` } })
    }

    if (deleted) {
      // Cek currentId setelah await: pengguna mungkin sudah berpindah lagu selama penghapusan berjalan.
      // Efek di useAudio akan mem-pause elemen audio dan melepas sumbernya. Lagu aktif yang dihapus
      // menghentikan pemutaran (bukan loncat otomatis); antrean tetap utuh tanpa lagu itu.
      if (get().currentId === id) {
        setPlaybackPosition(0)
        set({ currentId: null, playing: false })
      }
      set((s) => ({ history: s.history.filter((h) => h !== id), cycle: s.cycle.filter((c) => c !== id) }))
      useQueue.getState().removeTrack(id)
    }

    try {
      set({ tracks: await getAllTracks() })
    } catch (e) {
      set({ notice: { kind: 'error', message: `Couldn't refresh your library: ${errorText(e)}. Reload the page.` } })
    }
  },

  play: (id) => {
    const { tracks } = get()
    if (!tracks.some((t) => t.id === id)) {
      set({ notice: { kind: 'warning', message: 'This track is no longer available.' } })
      return
    }
    get().playList(
      tracks.map((t) => t.id),
      id,
    )
  },

  playList: (ids, startId) => {
    const available = availableIds(get().tracks)
    const list = ids.filter((id) => available.has(id))
    if (!list.length) {
      set({ notice: { kind: 'warning', message: 'There are no playable tracks.' } })
      return
    }
    const start = startId != null && list.includes(startId) ? list.indexOf(startId) : 0
    const id = list[start]
    withInternalQueueChange(() => useQueue.getState().setQueue(list, start))
    setPlaybackPosition(0)
    set({ currentId: id, playing: true, failedIds: [], notice: null, history: [id], cycle: [id] })
  },

  playQueueItem: (position) => {
    const q = useQueue.getState()
    const id = q.trackIds[position]
    if (id === undefined || !availableIds(get().tracks).has(id)) return
    set({ failedIds: [], notice: null })
    goTo(position)
  },

  setPlaying: (playing) => set({ playing }),

  trackEnded: (id) => {
    if (get().currentId !== id) return // bukan lagu aktif (event basi): abaikan
    get().next(true)
  },

  next: (auto = false) => {
    if (get().currentId == null && startFromQueue()) return
    applyNext(resolveNext(context(), auto))
  },

  prev: () => {
    const s = get()
    if (s.currentId == null) {
      startFromQueue()
      return
    }
    const r = resolvePrev(context(), getPlaybackPosition())
    if (r.kind === 'restart') return restartCurrent()
    if (r.kind === 'go') return goTo(r.index, { historyLength: r.historyLength })
    if (r.reason === 'unavailable') {
      set({ playing: false, notice: { kind: 'warning', message: 'None of the tracks in the queue are available.' } })
    }
  },

  toggleShuffle: () =>
    set((s) => {
      const shuffle = !s.shuffle
      // Antrean tidak disentuh. Mengaktifkan Shuffle memulai siklus acak baru dari lagu yang sedang diputar.
      return { shuffle, cycle: shuffle && s.currentId ? [s.currentId] : [] }
    }),
  cycleRepeat: () => set((s) => ({ repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' })),

  /**
   * Dipanggil saat lagu aktif gagal diputar. Lagu itu ditandai gagal, lalu pemutaran lanjut ke lagu
   * berikutnya menurut antrean (dan Shuffle) yang belum gagal. Berhenti jika tidak ada kandidat,
   * jadi tidak mungkin ada retry tanpa akhir.
   */
  playbackError: (message) => {
    const s = get()
    const failed = new Set(s.failedIds)
    if (s.currentId) failed.add(s.currentId)
    const failedIds = [...failed]
    const stop = (extra = '') =>
      set({ playing: false, failedIds, notice: { kind: 'error', message: `${message}${extra}` } })

    if (!s.currentId) return stop()
    const q = queueSnapshot()
    const r = resolveNext(
      {
        queue: q,
        // Lagu yang gagal dikeluarkan dari `available`, jadi Repeat One tidak mungkin mengulangnya tanpa akhir.
        repeat: s.repeat,
        shuffle: s.shuffle,
        available: availableIds(s.tracks, failedIds),
        cycle: s.cycle,
      },
      true,
    )
    if (r.kind === 'go') {
      const target = s.tracks.find((t) => t.id === q.trackIds[r.index])
      set({ failedIds })
      goTo(r.index, { newCycle: r.newCycle })
      set({ notice: { kind: 'error', message: `${message} Skipping to "${target?.title ?? 'the next track'}".` } })
      return
    }
    if (r.kind === 'stop' && r.reason === 'end') return stop(' That was the last track in the queue.')
    return stop(q.trackIds.length > 1 ? ' No other tracks can be played.' : '')
  },

  /** Dipanggil saat audio benar-benar mulai berbunyi: rangkaian error dianggap selesai. */
  markPlayable: () => {
    if (get().failedIds.length) set({ failedIds: [] })
  },

  dismissNotice: () => set({ notice: null }),
  }
})

/**
 * Sinkronisasi dari antrean ke player: jika antrean diubah dari luar (hapus/ganti/kosongkan) dan lagu aktifnya
 * ikut berubah, lagu yang sedang dimuat mengikuti antrean. Perubahan antrean yang dibuat player sendiri
 * dikecualikan (withInternalQueueChange). Saat belum ada lagu termuat tidak ada yang dilakukan.
 */
useQueue.subscribe((q) => {
  if (internalQueueChange) return
  const s = usePlayer.getState()
  if (s.currentId == null) return
  const queueCurrent = currentTrackId(q)
  if (queueCurrent === s.currentId) return
  setPlaybackPosition(0)
  if (queueCurrent == null) {
    usePlayer.setState({ currentId: null, playing: false })
    return
  }
  usePlayer.setState({
    currentId: queueCurrent,
    history: pushHistory(s.history, queueCurrent),
    cycle: s.cycle.includes(queueCurrent) ? s.cycle : [...s.cycle, queueCurrent],
  })
})
