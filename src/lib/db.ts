import { openDB, type DBSchema } from 'idb'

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

interface MusikDB extends DBSchema {
  tracks: {
    key: string
    value: Track
    indexes: { 'by-added': number }
  }
}

const dbPromise = openDB<MusikDB>('musik-ku', 1, {
  upgrade(db) {
    const store = db.createObjectStore('tracks', { keyPath: 'id' })
    store.createIndex('by-added', 'addedAt')
  },
})

export async function getAllTracks(): Promise<Track[]> {
  const db = await dbPromise
  const all = await db.getAllFromIndex('tracks', 'by-added')
  return all.reverse() // terbaru di atas
}

export async function putTrack(track: Track) {
  const db = await dbPromise
  await db.put('tracks', track)
}

export async function deleteTrack(id: string) {
  const db = await dbPromise
  await db.delete('tracks', id)
}
