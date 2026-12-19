import { create } from 'zustand'
import { deleteTrack, getAllTracks, type Track } from './db'
import { importFiles, type ImportResult } from './importFiles'
import { refreshStorage } from './appStatus'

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

  load: () => Promise<void>
  add: (files: FileList | File[]) => Promise<void>
  remove: (id: string) => Promise<void>
  play: (id: string) => void
  setPlaying: (v: boolean) => void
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
      message: `Penyimpanan penuh: ${added} lagu tersimpan, ${unsaved} belum tersimpan. Hapus beberapa lagu atau kosongkan ruang di perangkat, lalu coba lagi.`,
    }
  }
  const parts: string[] = []
  if (r.failed.length) {
    const names = r.failed.slice(0, 3).map((f) => f.name).join(', ')
    const more = r.failed.length > 3 ? `, dan ${r.failed.length - 3} lainnya` : ''
    parts.push(`${added} lagu ditambahkan, ${r.failed.length} gagal disimpan: ${names}${more}. Coba tambahkan lagi.`)
  }
  if (r.ignored) parts.push(`${r.ignored} file dilewati karena bukan file audio yang didukung.`)
  if (!parts.length) return null
  return { kind: r.failed.length ? 'error' : 'warning', message: parts.join(' ') }
}

export const usePlayer = create<PlayerState>((set, get) => ({
  tracks: [],
  currentId: null,
  playing: false,
  shuffle: false,
  repeat: 'off',
  importing: null,
  notice: null,
  failedIds: [],

  load: async () => {
    try {
      set({ tracks: await getAllTracks() })
    } catch (e) {
      set({ notice: { kind: 'error', message: `Library gagal dimuat: ${errorText(e)}. Coba muat ulang halaman.` } })
    }
  },

  add: async (files) => {
    if (get().importing) return
    set({ importing: { done: 0, total: 0 }, notice: null })
    try {
      const result = await importFiles(files, (done, total) => set({ importing: { done, total } }))
      set({ notice: summarizeImport(result) })
    } catch (e) {
      set({ notice: { kind: 'error', message: `Import gagal: ${errorText(e)}` } })
    } finally {
      // Apa pun hasilnya: sinkronkan UI dengan isi database dan kembalikan status ke normal.
      try {
        set({ tracks: await getAllTracks() })
      } catch (e) {
        set({ notice: { kind: 'error', message: `Daftar lagu gagal dimuat ulang: ${errorText(e)}. Muat ulang halaman.` } })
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
      set({ notice: { kind: 'error', message: `Lagu gagal dihapus: ${errorText(e)}` } })
    }

    // Cek currentId setelah await: pengguna mungkin sudah berpindah lagu selama penghapusan berjalan.
    // Efek di useAudio akan mem-pause elemen audio dan melepas sumbernya.
    if (deleted && get().currentId === id) set({ currentId: null, playing: false })

    try {
      set({ tracks: await getAllTracks() })
    } catch (e) {
      set({ notice: { kind: 'error', message: `Daftar lagu gagal dimuat ulang: ${errorText(e)}. Muat ulang halaman.` } })
    }
  },

  play: (id) => set({ currentId: id, playing: true, failedIds: [], notice: null }),
  setPlaying: (playing) => set({ playing }),

  next: (auto = false) => {
    const { tracks, currentId, shuffle, repeat } = get()
    if (!tracks.length) return
    if (auto && repeat === 'one') return set({ playing: true }) // diputar ulang oleh elemen audio
    const i = tracks.findIndex((t) => t.id === currentId)
    if (shuffle && tracks.length > 1) {
      let j = i
      while (j === i) j = Math.floor(Math.random() * tracks.length)
      return set({ currentId: tracks[j].id, playing: true })
    }
    const isLast = i === tracks.length - 1
    if (isLast && auto && repeat === 'off') return set({ playing: false })
    set({ currentId: tracks[(i + 1) % tracks.length].id, playing: true })
  },

  prev: () => {
    const { tracks, currentId } = get()
    if (!tracks.length) return
    const i = tracks.findIndex((t) => t.id === currentId)
    set({ currentId: tracks[(i - 1 + tracks.length) % tracks.length].id, playing: true })
  },

  toggleShuffle: () => set((s) => ({ shuffle: !s.shuffle })),
  cycleRepeat: () => set((s) => ({ repeat: s.repeat === 'off' ? 'all' : s.repeat === 'all' ? 'one' : 'off' })),

  /**
   * Dipanggil saat lagu aktif gagal diputar. Lagu itu ditandai gagal, lalu pemutaran
   * lanjut ke lagu lain yang belum gagal. Berhenti jika tidak ada lagi kandidat,
   * jadi tidak mungkin ada retry tanpa akhir.
   */
  playbackError: (message) => {
    const { tracks, currentId, failedIds, shuffle, repeat } = get()
    const failed = new Set(failedIds)
    if (currentId) failed.add(currentId)
    const stop = (extra = '') =>
      set({ playing: false, failedIds: [...failed], notice: { kind: 'error', message: `${message}${extra}` } })

    if (!currentId) return stop()
    const candidates = tracks.filter((t) => !failed.has(t.id))
    if (!candidates.length) return stop(tracks.length > 1 ? ' Tidak ada lagu lain yang bisa diputar.' : '')

    let target: Track | undefined
    if (shuffle) {
      target = candidates[Math.floor(Math.random() * candidates.length)]
    } else {
      const i = tracks.findIndex((t) => t.id === currentId)
      const steps = repeat === 'off' ? tracks.length - 1 - i : tracks.length
      for (let k = 1; k <= steps; k++) {
        const t = tracks[(i + k) % tracks.length]
        if (!failed.has(t.id)) {
          target = t
          break
        }
      }
    }
    if (!target) return stop(' Sudah di akhir daftar.')

    set({
      currentId: target.id,
      playing: true,
      failedIds: [...failed],
      notice: { kind: 'error', message: `${message} Lanjut ke "${target.title}".` },
    })
  },

  /** Dipanggil saat audio benar-benar mulai berbunyi: rangkaian error dianggap selesai. */
  markPlayable: () => {
    if (get().failedIds.length) set({ failedIds: [] })
  },

  dismissNotice: () => set({ notice: null }),
}))
