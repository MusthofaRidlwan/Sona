import { openDB, type DBSchema, type IDBPDatabase, type IDBPTransaction, type StoreNames } from 'idb'
import { normalizeQueue, removeTrack as removeFromQueue } from './queueModel'

/**
 * JANGAN mengganti nama database ini. Nama ini memegang seluruh library pengguna,
 * juga setelah aplikasi berganti nama (Musik-Ku -> Sona).
 */
export const DB_NAME = 'musik-ku'
/** v1: store `tracks`. v2: menambah `favorites`, `playlists`, `settings`, `queue` (hanya menambah). */
export const DB_VERSION = 2

export interface Track {
  id: string
  title: string
  artist: string
  album: string
  duration: number // detik
  addedAt: number
  file: Blob // salinan file audio, disimpan di IndexedDB
  cover?: Blob
}

export interface FavoriteRecord {
  trackId: string
  addedAt: number
}

export interface PlaylistRecord {
  id: string
  name: string
  description: string
  /** Urutan lagu; hanya berisi track ID (tanpa duplikat), tidak pernah menyalin data lagu. */
  trackIds: string[]
  createdAt: number
  updatedAt: number
}

export interface SettingRecord {
  key: string
  value: unknown
  updatedAt: number
}

export interface QueueRecord {
  id: 'main'
  trackIds: string[]
  index: number | null
  updatedAt: number
}

export interface MusikDB extends DBSchema {
  tracks: {
    key: string
    value: Track
    indexes: { 'by-added': number }
  }
  favorites: {
    key: string
    value: FavoriteRecord
    indexes: { 'by-added': number }
  }
  playlists: {
    key: string
    value: PlaylistRecord
    indexes: { 'by-updated': number }
  }
  settings: {
    key: string
    value: SettingRecord
  }
  queue: {
    key: string
    value: QueueRecord
  }
}

export type MusikTx = IDBPTransaction<MusikDB, StoreNames<MusikDB>[], 'versionchange'>

/**
 * Migrasi skema. Aturan keselamatan:
 *  - hanya MENAMBAH store/index yang belum ada; tidak pernah menghapus, mengganti nama, atau menulis ulang data;
 *  - idempoten: aman dijalankan pada database v0 (baru), v1 (data V1), atau yang sebagian sudah lengkap;
 *  - berjalan di dalam transaksi versionchange: jika melempar error, IndexedDB membatalkan seluruh upgrade
 *    dan database tetap di versi lama dengan datanya utuh.
 */
export function migrate(db: IDBPDatabase<MusikDB>, tx: MusikTx) {
  // v1 (skema asli V1). Pada database lama store ini sudah berisi lagu pengguna: jangan disentuh.
  if (!db.objectStoreNames.contains('tracks')) {
    const store = db.createObjectStore('tracks', { keyPath: 'id' })
    store.createIndex('by-added', 'addedAt')
  } else {
    const store = tx.objectStore('tracks')
    if (!store.indexNames.contains('by-added')) store.createIndex('by-added', 'addedAt')
  }

  // v2: store baru.
  if (!db.objectStoreNames.contains('favorites')) {
    const store = db.createObjectStore('favorites', { keyPath: 'trackId' })
    store.createIndex('by-added', 'addedAt')
  }
  if (!db.objectStoreNames.contains('playlists')) {
    const store = db.createObjectStore('playlists', { keyPath: 'id' })
    store.createIndex('by-updated', 'updatedAt')
  }
  if (!db.objectStoreNames.contains('settings')) {
    db.createObjectStore('settings', { keyPath: 'key' })
  }
  if (!db.objectStoreNames.contains('queue')) {
    db.createObjectStore('queue', { keyPath: 'id' })
  }
}

const blockedListeners = new Set<() => void>()
/** Dipanggil saat upgrade database tertahan karena aplikasi masih terbuka di tab lain (versi lama). */
export function onDbBlocked(cb: () => void) {
  blockedListeners.add(cb)
  return () => blockedListeners.delete(cb)
}

let dbPromise: Promise<IDBPDatabase<MusikDB>> | null = null

export function getDb(): Promise<IDBPDatabase<MusikDB>> {
  if (!dbPromise) {
    const opening = openDB<MusikDB>(DB_NAME, DB_VERSION, {
      upgrade(db, _oldVersion, _newVersion, tx) {
        migrate(db, tx as MusikTx)
      },
      blocked() {
        blockedListeners.forEach((cb) => cb())
      },
      blocking() {
        // Tab lain butuh upgrade database: lepaskan koneksi ini supaya tidak menghalanginya.
        opening.then((d) => d.close()).catch(() => {})
        if (dbPromise === opening) dbPromise = null
      },
      terminated() {
        if (dbPromise === opening) dbPromise = null
      },
    })
    dbPromise = opening
    // Gagal membuka (mis. upgrade dibatalkan): jangan cache kegagalannya; data lama tetap utuh di disk.
    opening.catch(() => {
      if (dbPromise === opening) dbPromise = null
    })
  }
  return dbPromise
}

const str = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() ? v : fallback)
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

/**
 * Bentuk Track yang valid dari record mentah. Data lama yang tidak lengkap diisi nilai bawaan.
 * Record tanpa id atau tanpa Blob audio tidak bisa diputar: dilewati dari daftar, tetapi TIDAK dihapus dari database.
 */
export function normalizeTrack(raw: unknown): Track | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Partial<Track>
  if (typeof r.id !== 'string' || !r.id) return null
  if (!(r.file instanceof Blob)) return null
  return {
    id: r.id,
    title: str(r.title, 'Tanpa judul'),
    artist: str(r.artist, 'Artis tidak diketahui'),
    album: str(r.album, 'Album tidak diketahui'),
    duration: num(r.duration, 0),
    addedAt: num(r.addedAt, 0),
    file: r.file,
    cover: r.cover instanceof Blob ? r.cover : undefined,
  }
}

export async function getAllTracks(): Promise<Track[]> {
  const db = await getDb()
  // Baca langsung dari store (bukan lewat index by-added): record lama tanpa addedAt tidak masuk index.
  const rows = await db.getAll('tracks')
  const tracks: Track[] = []
  for (const row of rows) {
    const t = normalizeTrack(row)
    if (t) tracks.push(t)
  }
  if (tracks.length !== rows.length) {
    console.warn(`${rows.length - tracks.length} record lagu tidak lengkap dilewati dari daftar (tidak dihapus dari database).`)
  }
  return tracks.sort((a, b) => b.addedAt - a.addedAt) // terbaru di atas
}

export async function getTrack(id: string): Promise<Track | undefined> {
  const db = await getDb()
  return normalizeTrack(await db.get('tracks', id)) ?? undefined
}

export async function putTrack(track: Track) {
  const db = await getDb()
  await db.put('tracks', track)
}

/**
 * Hapus lagu beserta semua referensinya (favorit, playlist, antrean) dalam SATU transaksi:
 * jika salah satu langkah gagal, tidak ada yang berubah.
 */
export async function deleteTrack(id: string) {
  const db = await getDb()
  const tx = db.transaction(['tracks', 'favorites', 'playlists', 'queue'], 'readwrite')
  try {
    await tx.objectStore('tracks').delete(id)
    await tx.objectStore('favorites').delete(id)

    const playlists = tx.objectStore('playlists')
    for (let cursor = await playlists.openCursor(); cursor; cursor = await cursor.continue()) {
      const p = cursor.value
      if (Array.isArray(p.trackIds) && p.trackIds.includes(id)) {
        await cursor.update({ ...p, trackIds: p.trackIds.filter((t) => t !== id), updatedAt: Date.now() })
      }
    }

    const queueStore = tx.objectStore('queue')
    const rawQueue = await queueStore.get('main')
    if (rawQueue) {
      const before = normalizeQueue(rawQueue)
      const after = removeFromQueue(before, id)
      if (after !== before) await queueStore.put({ id: 'main', ...after, updatedAt: Date.now() })
    }
    await tx.done
  } catch (e) {
    // Error JavaScript di tengah transaksi TIDAK membatalkannya secara otomatis (hanya error request yang begitu).
    // Batalkan eksplisit supaya penghapusan setengah jalan tidak ter-commit.
    tx.done.catch(() => {})
    try {
      tx.abort()
    } catch {
      // transaksi sudah selesai/dibatalkan
    }
    throw e
  }
}
