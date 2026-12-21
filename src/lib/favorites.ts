import { getDb, normalizeTrack, type Track } from './db'

/** Tandai lagu sebagai favorit. true = baru ditambahkan, false = sudah favorit. Ditolak jika lagunya tidak ada. */
export async function addFavorite(trackId: string): Promise<boolean> {
  const db = await getDb()
  const tx = db.transaction(['tracks', 'favorites'], 'readwrite')
  if ((await tx.objectStore('tracks').getKey(trackId)) === undefined) {
    tx.abort()
    await tx.done.catch(() => {})
    throw new Error('Track not found in your library.')
  }
  const favorites = tx.objectStore('favorites')
  const exists = (await favorites.getKey(trackId)) !== undefined
  if (!exists) await favorites.put({ trackId, addedAt: Date.now() })
  await tx.done
  return !exists
}

/** Hapus dari favorit. true = ada dan dihapus. Lagunya sendiri tidak disentuh. */
export async function removeFavorite(trackId: string): Promise<boolean> {
  const db = await getDb()
  const tx = db.transaction('favorites', 'readwrite')
  const exists = (await tx.store.getKey(trackId)) !== undefined
  if (exists) await tx.store.delete(trackId)
  await tx.done
  return exists
}

/** Balik status favorit. Mengembalikan status baru. */
export async function toggleFavorite(trackId: string): Promise<boolean> {
  return (await isFavorite(trackId)) ? (await removeFavorite(trackId), false) : (await addFavorite(trackId), true)
}

export async function isFavorite(trackId: string): Promise<boolean> {
  const db = await getDb()
  return (await db.getKey('favorites', trackId)) !== undefined
}

/** ID favorit yang lagunya masih ada, yang terbaru difavoritkan di atas. */
export async function getFavoriteIds(): Promise<string[]> {
  const db = await getDb()
  const [favorites, existing] = await Promise.all([db.getAll('favorites'), db.getAllKeys('tracks')])
  const available = new Set<string>(existing)
  return favorites
    .filter((f) => typeof f?.trackId === 'string' && available.has(f.trackId))
    .sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0))
    .map((f) => f.trackId)
}

/** Lagu favorit (rujukan ke track yang sudah ada, bukan salinan). Referensi yang sudah tidak ada dilewati. */
export async function getFavoriteTracks(): Promise<Track[]> {
  const db = await getDb()
  const ids = await getFavoriteIds()
  const tracks: Track[] = []
  for (const id of ids) {
    const t = normalizeTrack(await db.get('tracks', id))
    if (t) tracks.push(t)
  }
  return tracks
}
