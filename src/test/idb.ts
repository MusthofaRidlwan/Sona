// Helper tes untuk IndexedDB sungguhan (fake-indexeddb), dipakai di lingkungan "node".
import 'fake-indexeddb/auto'
import { IDBFactory } from 'fake-indexeddb'
import { vi } from 'vitest'
import type { Track } from '../lib/db'

/** Database kosong baru + registry modul baru (db.ts membuka koneksi ulang). */
export function resetIndexedDB() {
  Object.assign(globalThis, { indexedDB: new IDBFactory() })
  vi.resetModules()
}

/** Mulai ulang "aplikasi": modul dimuat ulang, tetapi database di disk dipertahankan. */
export function restartApp() {
  vi.resetModules()
}

export function makeTrack(id: string, patch: Partial<Track> = {}): Track {
  return {
    id,
    title: `Judul ${id}`,
    artist: `Artis ${id}`,
    album: `Album ${id}`,
    duration: 100,
    addedAt: 1000,
    file: new Blob([`audio-${id}`], { type: 'audio/mpeg' }),
    ...patch,
  }
}

/** Jam yang selalu maju supaya urutan "terbaru" deterministik. */
export function tickingClock(start = 1000, step = 1000) {
  let t = start
  return vi.spyOn(Date, 'now').mockImplementation(() => (t += step))
}
