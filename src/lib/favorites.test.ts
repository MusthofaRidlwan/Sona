// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTrack, resetIndexedDB, tickingClock } from '../test/idb'

let db: typeof import('./db')
let fav: typeof import('./favorites')

afterEach(() => vi.restoreAllMocks())

beforeEach(async () => {
  resetIndexedDB()
  db = await import('./db')
  fav = await import('./favorites')
  for (const id of ['a', 'b', 'c']) await db.putTrack(makeTrack(id, { addedAt: id.charCodeAt(0) }))
})

describe('Favorites', () => {
  it('menambah, memeriksa, dan menghapus favorit', async () => {
    expect(await fav.isFavorite('a')).toBe(false)
    expect(await fav.addFavorite('a')).toBe(true)
    expect(await fav.addFavorite('a')).toBe(false) // sudah favorit: tidak digandakan
    expect(await fav.isFavorite('a')).toBe(true)
    expect(await fav.removeFavorite('a')).toBe(true)
    expect(await fav.removeFavorite('a')).toBe(false)
    expect(await fav.isFavorite('a')).toBe(false)
  })

  it('daftar favorit urut terbaru di atas dan berupa rujukan ke track yang sama (bukan salinan)', async () => {
    tickingClock()
    await fav.addFavorite('b')
    await fav.addFavorite('a')
    await fav.addFavorite('c')
    expect(await fav.getFavoriteIds()).toEqual(['c', 'a', 'b'])

    const tracksBefore = (await db.getAllTracks()).length
    const favorites = await fav.getFavoriteTracks()
    expect(favorites.map((t) => t.id)).toEqual(['c', 'a', 'b'])
    expect(await favorites[0].file.text()).toBe('audio-c') // audio yang sama dengan di library
    expect((await db.getAllTracks()).length).toBe(tracksBefore) // tidak ada track baru
    expect(await (await db.getDb()).count('favorites')).toBe(3) // hanya catatan {trackId, addedAt}
  })

  it('menolak memfavoritkan lagu yang tidak ada dan tidak menyisakan catatan', async () => {
    await expect(fav.addFavorite('tidak-ada')).rejects.toThrow(/tidak ditemukan/i)
    expect(await (await db.getDb()).count('favorites')).toBe(0)
  })

  it('menghapus dari favorit tidak menghapus lagunya', async () => {
    await fav.addFavorite('a')
    await fav.removeFavorite('a')
    expect((await db.getAllTracks()).map((t) => t.id).sort()).toEqual(['a', 'b', 'c'])
  })

  it('toggleFavorite membalik status dan mengembalikan status baru', async () => {
    expect(await fav.toggleFavorite('a')).toBe(true)
    expect(await fav.toggleFavorite('a')).toBe(false)
  })

  it('menghapus lagu juga menghapus catatan favoritnya', async () => {
    await fav.addFavorite('a')
    await db.deleteTrack('a')
    expect(await (await db.getDb()).count('favorites')).toBe(0)
  })

  it('referensi favorit yang lagunya sudah tidak ada (data basi) dilewati dengan aman', async () => {
    await fav.addFavorite('a')
    await (await db.getDb()).put('favorites', { trackId: 'hantu', addedAt: 99999 }) // basi: lagunya tidak pernah ada
    expect(await fav.getFavoriteIds()).toEqual(['a'])
    expect((await fav.getFavoriteTracks()).map((t) => t.id)).toEqual(['a'])
  })
})
