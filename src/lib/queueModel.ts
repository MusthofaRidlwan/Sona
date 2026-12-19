// Model antrean (queue) sebagai fungsi murni: tanpa database, tanpa React.
// Antrean menyimpan urutan track ID secara eksplisit dan tidak bergantung pada urutan Library.

export type QueueRepeat = 'off' | 'all' | 'one'

export interface QueueState {
  /** Urutan putar eksplisit. ID yang sama boleh muncul lebih dari sekali. */
  trackIds: string[]
  /** Posisi lagu aktif di trackIds, atau null jika belum ada yang dipilih. */
  index: number | null
}

export const emptyQueue = (): QueueState => ({ trackIds: [], index: null })

export function currentTrackId(q: QueueState): string | null {
  return q.index != null ? (q.trackIds[q.index] ?? null) : null
}

/** Pindahkan satu elemen array (salinan baru). Indeks di luar batas: array dikembalikan apa adanya. */
export function moveArrayItem<T>(arr: readonly T[], from: number, to: number): T[] {
  const copy = [...arr]
  if (!Number.isInteger(from) || !Number.isInteger(to)) return copy
  if (from < 0 || from >= copy.length || to < 0 || to >= copy.length) return copy
  const [item] = copy.splice(from, 1)
  copy.splice(to, 0, item)
  return copy
}

/** Buat antrean baru dari daftar ID; startIndex memilih lagu aktif (di luar batas = tidak ada yang dipilih). */
export function setQueue(ids: readonly string[], startIndex: number | null = 0): QueueState {
  const trackIds = [...ids]
  const valid = startIndex != null && Number.isInteger(startIndex) && startIndex >= 0 && startIndex < trackIds.length
  return { trackIds, index: valid ? startIndex : null }
}

/** Tambah lagu ke akhir antrean, atau tepat setelah lagu aktif ('next'). Lagu aktif tidak berubah. */
export function enqueue(q: QueueState, ids: readonly string[], where: 'end' | 'next' = 'end'): QueueState {
  if (!ids.length) return q
  const at = where === 'end' ? q.trackIds.length : q.index == null ? 0 : q.index + 1
  const trackIds = [...q.trackIds.slice(0, at), ...ids, ...q.trackIds.slice(at)]
  // Menyisipkan di depan lagu aktif (hanya mungkin saat index null) tidak menggeser apa pun.
  return { trackIds, index: q.index }
}

/**
 * Buang item yang tidak lolos filter. Lagu aktif ikut bergeser:
 * - lagu aktif masih ada: index mengikuti posisi barunya;
 * - lagu aktif ikut terbuang: index menunjuk item yang menggantikannya di posisi yang sama,
 *   atau null jika tidak ada lagi di belakangnya.
 */
function filterQueue(q: QueueState, keep: (id: string, i: number) => boolean): QueueState {
  const trackIds: string[] = []
  let keptBefore = 0
  let currentKept = false
  q.trackIds.forEach((id, i) => {
    const ok = keep(id, i)
    if (ok) trackIds.push(id)
    if (q.index == null) return
    if (i < q.index && ok) keptBefore++
    if (i === q.index) currentKept = ok
  })
  if (trackIds.length === q.trackIds.length) return q
  if (q.index == null) return { trackIds, index: null }
  if (currentKept) return { trackIds, index: keptBefore }
  return { trackIds, index: keptBefore < trackIds.length ? keptBefore : null }
}

export function removeAt(q: QueueState, position: number): QueueState {
  if (!Number.isInteger(position) || position < 0 || position >= q.trackIds.length) return q
  return filterQueue(q, (_id, i) => i !== position)
}

/** Buang semua kemunculan track ID (mis. lagu dihapus dari Library). */
export function removeTrack(q: QueueState, id: string): QueueState {
  return filterQueue(q, (t) => t !== id)
}

/** Buang ID yang tidak lagi tersedia. */
export function sanitizeQueue(q: QueueState, available: ReadonlySet<string>): QueueState {
  return filterQueue(q, (t) => available.has(t))
}

/** Pindahkan item antrean; lagu aktif tetap lagu yang sama. */
export function moveItem(q: QueueState, from: number, to: number): QueueState {
  const n = q.trackIds.length
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= n || to >= n || from === to) return q
  const trackIds = moveArrayItem(q.trackIds, from, to)
  let index = q.index
  if (index != null) {
    if (from === index) index = to
    else if (from < index && to >= index) index = index - 1
    else if (from > index && to <= index) index = index + 1
  }
  return { trackIds, index }
}

/** Pilih lagu aktif lewat posisi. Posisi tidak valid: tidak berubah. */
export function selectIndex(q: QueueState, position: number): QueueState {
  if (!Number.isInteger(position) || position < 0 || position >= q.trackIds.length) return q
  return { trackIds: q.trackIds, index: position }
}

/** Pilih lagu aktif lewat ID (kemunculan pertama; jika ID sedang aktif, tetap di posisinya). */
export function selectTrack(q: QueueState, id: string): QueueState {
  if (currentTrackId(q) === id) return q
  const position = q.trackIds.indexOf(id)
  return position === -1 ? q : { trackIds: q.trackIds, index: position }
}

export interface QueueStep {
  queue: QueueState
  /** true jika sudah di ujung antrean dan tidak ada lagu berikutnya (queue tidak berubah). */
  ended: boolean
}

/**
 * Lagu berikutnya menurut urutan antrean.
 * auto = true berarti dipicu lagu selesai (repeat 'one' mengulang lagu yang sama).
 */
export function queueNext(q: QueueState, repeat: QueueRepeat = 'off', auto = false): QueueStep {
  const n = q.trackIds.length
  if (!n || q.index == null) return { queue: q, ended: true }
  if (auto && repeat === 'one') return { queue: q, ended: false }
  if (q.index < n - 1) return { queue: { trackIds: q.trackIds, index: q.index + 1 }, ended: false }
  if (repeat === 'all') return { queue: { trackIds: q.trackIds, index: 0 }, ended: false }
  return { queue: q, ended: true }
}

/** Lagu sebelumnya. Di lagu pertama: lompat ke yang terakhir hanya jika repeat 'all', selain itu tetap di awal. */
export function queuePrev(q: QueueState, repeat: QueueRepeat = 'off'): QueueState {
  const n = q.trackIds.length
  if (!n || q.index == null) return q
  if (q.index > 0) return { trackIds: q.trackIds, index: q.index - 1 }
  return repeat === 'all' ? { trackIds: q.trackIds, index: n - 1 } : q
}

/** Bentuk antrean dari data mentah (mis. dari database) secara defensif. */
export function normalizeQueue(raw: unknown): QueueState {
  if (!raw || typeof raw !== 'object') return emptyQueue()
  const r = raw as { trackIds?: unknown; index?: unknown }
  const trackIds = Array.isArray(r.trackIds) ? r.trackIds.filter((t): t is string => typeof t === 'string' && t.length > 0) : []
  const rawIndex = typeof r.index === 'number' && Number.isInteger(r.index) ? r.index : null
  // Jika ada ID tak valid yang disaring, posisi lama tidak bisa dipercaya; pilih ulang hanya bila masih dalam batas.
  const sameLength = Array.isArray(r.trackIds) && trackIds.length === r.trackIds.length
  const index = sameLength && rawIndex != null && rawIndex >= 0 && rawIndex < trackIds.length ? rawIndex : null
  return { trackIds, index }
}
