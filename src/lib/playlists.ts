import { getDb, normalizeTrack, type PlaylistRecord, type Track } from './db'
import { moveArrayItem } from './queueModel'

export interface AddResult {
  added: string[]
  skipped: { id: string; reason: 'missing' | 'duplicate' }[]
}

export interface PlaylistWithTracks {
  playlist: PlaylistRecord
  /** Lagu yang masih tersedia, sesuai urutan playlist. */
  tracks: Track[]
  /** ID di playlist yang lagunya sudah tidak ada (dilewati, tidak membuat error). */
  missingIds: string[]
}

function cleanName(name: string) {
  const n = typeof name === 'string' ? name.trim() : ''
  if (!n) throw new Error('Nama playlist tidak boleh kosong.')
  return n
}

/** Daftar ID dari record playlist, defensif terhadap data yang rusak. */
function idsOf(p: PlaylistRecord): string[] {
  return Array.isArray(p.trackIds) ? p.trackIds.filter((t): t is string => typeof t === 'string') : []
}

export async function createPlaylist(name: string, description = ''): Promise<PlaylistRecord> {
  const now = Date.now()
  const playlist: PlaylistRecord = {
    id: crypto.randomUUID(),
    name: cleanName(name),
    description: description.trim(),
    trackIds: [],
    createdAt: now,
    updatedAt: now,
  }
  const db = await getDb()
  await db.put('playlists', playlist)
  return playlist
}

export async function updatePlaylist(id: string, patch: { name?: string; description?: string }): Promise<PlaylistRecord> {
  const db = await getDb()
  const tx = db.transaction('playlists', 'readwrite')
  const current = await tx.store.get(id)
  if (!current) {
    tx.abort()
    await tx.done.catch(() => {})
    throw new Error('Playlist tidak ditemukan.')
  }
  const next: PlaylistRecord = {
    ...current,
    name: patch.name !== undefined ? cleanName(patch.name) : current.name,
    description: patch.description !== undefined ? patch.description.trim() : current.description,
    updatedAt: Date.now(),
  }
  await tx.store.put(next)
  await tx.done
  return next
}

/** Hapus playlist saja. Lagu dan file audio tidak disentuh. true = ada dan dihapus. */
export async function deletePlaylist(id: string): Promise<boolean> {
  const db = await getDb()
  const tx = db.transaction('playlists', 'readwrite')
  const exists = (await tx.store.getKey(id)) !== undefined
  if (exists) await tx.store.delete(id)
  await tx.done
  return exists
}

export async function getPlaylist(id: string): Promise<PlaylistRecord | undefined> {
  const db = await getDb()
  return db.get('playlists', id)
}

/** Semua playlist, yang terakhir diubah di atas. */
export async function listPlaylists(): Promise<PlaylistRecord[]> {
  const db = await getDb()
  return (await db.getAll('playlists')).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
}

/**
 * Tambah lagu ke akhir playlist (urutan input dipertahankan).
 * Lagu yang tidak ada di library atau sudah ada di playlist dilewati dan dilaporkan, bukan error.
 */
export async function addTracksToPlaylist(id: string, trackIds: readonly string[]): Promise<AddResult> {
  const db = await getDb()
  const tx = db.transaction(['playlists', 'tracks'], 'readwrite')
  const playlists = tx.objectStore('playlists')
  const current = await playlists.get(id)
  if (!current) {
    tx.abort()
    await tx.done.catch(() => {})
    throw new Error('Playlist tidak ditemukan.')
  }
  const existing = idsOf(current)
  const present = new Set(existing)
  const result: AddResult = { added: [], skipped: [] }
  for (const trackId of trackIds) {
    if (present.has(trackId)) {
      result.skipped.push({ id: trackId, reason: 'duplicate' })
    } else if ((await tx.objectStore('tracks').getKey(trackId)) === undefined) {
      result.skipped.push({ id: trackId, reason: 'missing' })
    } else {
      present.add(trackId)
      result.added.push(trackId)
    }
  }
  if (result.added.length) {
    await playlists.put({ ...current, trackIds: [...existing, ...result.added], updatedAt: Date.now() })
  }
  await tx.done
  return result
}

/** Keluarkan lagu dari playlist (lagunya tetap ada di library). true = ada dan dikeluarkan. */
export async function removeTrackFromPlaylist(id: string, trackId: string): Promise<boolean> {
  const db = await getDb()
  const tx = db.transaction('playlists', 'readwrite')
  const current = await tx.store.get(id)
  if (!current) {
    tx.abort()
    await tx.done.catch(() => {})
    throw new Error('Playlist tidak ditemukan.')
  }
  const before = idsOf(current)
  const after = before.filter((t) => t !== trackId)
  const changed = after.length !== before.length
  if (changed) await tx.store.put({ ...current, trackIds: after, updatedAt: Date.now() })
  await tx.done
  return changed
}

/** Pindahkan satu lagu di dalam playlist. Posisi di luar batas ditolak dengan error. */
export async function moveTrackInPlaylist(id: string, from: number, to: number): Promise<PlaylistRecord> {
  const db = await getDb()
  const tx = db.transaction('playlists', 'readwrite')
  const current = await tx.store.get(id)
  const ids = current ? idsOf(current) : []
  if (!current || !Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < 0 || from >= ids.length || to >= ids.length) {
    tx.abort()
    await tx.done.catch(() => {})
    throw new Error(current ? 'Posisi lagu tidak valid.' : 'Playlist tidak ditemukan.')
  }
  const next = { ...current, trackIds: moveArrayItem(ids, from, to), updatedAt: Date.now() }
  await tx.store.put(next)
  await tx.done
  return next
}

/**
 * Atur ulang seluruh urutan playlist. orderedIds harus berisi persis lagu yang sama dengan
 * isi playlist saat ini (hanya urutannya yang boleh berbeda); selain itu ditolak supaya tidak ada lagu hilang.
 */
export async function setPlaylistOrder(id: string, orderedIds: readonly string[]): Promise<PlaylistRecord> {
  const db = await getDb()
  const tx = db.transaction('playlists', 'readwrite')
  const current = await tx.store.get(id)
  const ids = current ? idsOf(current) : []
  const sameMembers =
    ids.length === orderedIds.length && new Set(orderedIds).size === orderedIds.length && orderedIds.every((t) => ids.includes(t))
  if (!current || !sameMembers) {
    tx.abort()
    await tx.done.catch(() => {})
    throw new Error(current ? 'Urutan baru harus berisi lagu yang sama persis dengan isi playlist.' : 'Playlist tidak ditemukan.')
  }
  const next = { ...current, trackIds: [...orderedIds], updatedAt: Date.now() }
  await tx.store.put(next)
  await tx.done
  return next
}

/** Ambil playlist beserta lagunya. Referensi yang sudah tidak tersedia dilewati dan dilaporkan di missingIds. */
export async function getPlaylistTracks(id: string): Promise<PlaylistWithTracks | undefined> {
  const db = await getDb()
  const playlist = await db.get('playlists', id)
  if (!playlist) return undefined
  const tracks: Track[] = []
  const missingIds: string[] = []
  for (const trackId of idsOf(playlist)) {
    const t = normalizeTrack(await db.get('tracks', trackId))
    if (t) tracks.push(t)
    else missingIds.push(trackId)
  }
  return { playlist, tracks, missingIds }
}
