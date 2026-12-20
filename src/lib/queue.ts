import { create } from 'zustand'
import { getDb } from './db'
import {
  currentTrackId,
  emptyQueue,
  enqueue as enqueueIds,
  moveItem,
  normalizeQueue,
  queueNext,
  queuePrev,
  removeAt as removeAtPosition,
  removeTrack as removeTrackId,
  sanitizeQueue,
  selectIndex,
  selectTrack,
  setQueue as buildQueue,
  type QueueRepeat,
  type QueueState,
} from './queueModel'

const QUEUE_KEY = 'main'

/** Baca antrean tersimpan. ID yang lagunya sudah tidak ada disaring (di memori; database tidak ditulis). */
export async function loadQueue(): Promise<QueueState> {
  const db = await getDb()
  const [raw, existing] = await Promise.all([db.get('queue', QUEUE_KEY), db.getAllKeys('tracks')])
  return sanitizeQueue(normalizeQueue(raw), new Set<string>(existing))
}

export async function saveQueue(q: QueueState): Promise<void> {
  const db = await getDb()
  await db.put('queue', { id: QUEUE_KEY, trackIds: [...q.trackIds], index: q.index, updatedAt: Date.now() })
}

interface QueueStore extends QueueState {
  loaded: boolean
  /** Pesan jika antrean gagal disimpan (state di memori tetap berlaku). */
  persistError: string | null

  load: () => Promise<void>
  /** Ganti seluruh antrean (mis. memutar playlist atau hasil filter library dari lagu ke-startIndex). */
  setQueue: (ids: readonly string[], startIndex?: number | null) => void
  enqueue: (ids: readonly string[], where?: 'end' | 'next') => void
  removeAt: (position: number) => void
  removeTrack: (id: string) => void
  move: (from: number, to: number) => void
  selectIndex: (position: number) => void
  selectTrack: (id: string) => void
  /** Maju ke lagu berikutnya. Mengembalikan false jika sudah di ujung antrean. */
  next: (repeat?: QueueRepeat, auto?: boolean) => boolean
  prev: (repeat?: QueueRepeat) => void
  /** Buang ID yang tidak lagi tersedia di library. */
  sanitize: (available: ReadonlySet<string>) => void
  clear: () => void
}

// Penyimpanan berurutan supaya perubahan beruntun tidak saling menimpa secara acak.
let saving: Promise<void> = Promise.resolve()

export const useQueue = create<QueueStore>((set, get) => {
  const snapshot = (): QueueState => ({ trackIds: get().trackIds, index: get().index })
  const apply = (q: QueueState) => {
    // Tidak ada perubahan (struktur data model dikembalikan apa adanya): jangan render ulang dan jangan tulis ke database.
    if (q.trackIds === get().trackIds && q.index === get().index) return
    set({ trackIds: q.trackIds, index: q.index })
    saving = saving
      .then(() => saveQueue(q))
      .then(() => {
        if (get().persistError) set({ persistError: null })
      })
      .catch((e: unknown) => set({ persistError: `Antrean gagal disimpan: ${e instanceof Error ? e.message : String(e)}` }))
  }

  return {
    ...emptyQueue(),
    loaded: false,
    persistError: null,

    load: async () => {
      const q = await loadQueue()
      set({ trackIds: q.trackIds, index: q.index, loaded: true })
    },
    setQueue: (ids, startIndex = 0) => apply(buildQueue(ids, startIndex)),
    enqueue: (ids, where = 'end') => apply(enqueueIds(snapshot(), ids, where)),
    removeAt: (position) => apply(removeAtPosition(snapshot(), position)),
    removeTrack: (id) => apply(removeTrackId(snapshot(), id)),
    move: (from, to) => apply(moveItem(snapshot(), from, to)),
    selectIndex: (position) => apply(selectIndex(snapshot(), position)),
    selectTrack: (id) => apply(selectTrack(snapshot(), id)),
    next: (repeat = 'off', auto = false) => {
      const step = queueNext(snapshot(), repeat, auto)
      apply(step.queue)
      return !step.ended
    },
    prev: (repeat = 'off') => apply(queuePrev(snapshot(), repeat)),
    sanitize: (available) => apply(sanitizeQueue(snapshot(), available)),
    clear: () => apply(emptyQueue()),
  }
})

/** ID lagu aktif menurut antrean (null jika belum ada yang dipilih). */
export const selectCurrentQueueId = (s: QueueState) => currentTrackId(s)
