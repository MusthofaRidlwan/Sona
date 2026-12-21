// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTrack, resetIndexedDB, restartApp, tickingClock } from '../test/idb'

let db: typeof import('./db')

afterEach(() => vi.restoreAllMocks())

beforeEach(async () => {
  resetIndexedDB()
  db = await import('./db')
  for (const id of ['a', 'b', 'c']) await db.putTrack(makeTrack(id))
})

describe('favoritesStore (terhubung ke data Favorites)', () => {
  it('toggle menyimpan ke database dan urutannya terbaru di depan', async () => {
    tickingClock() // cap waktu berbeda supaya urutan "terbaru" deterministik
    const { useFavorites } = await import('./favoritesStore')
    const fav = await import('./favorites')
    expect(await useFavorites.getState().toggle('a')).toBeNull()
    expect(await useFavorites.getState().toggle('b')).toBeNull()
    expect(useFavorites.getState().ids).toEqual(['b', 'a'])
    expect(useFavorites.getState().set.has('a')).toBe(true)
    expect(await fav.getFavoriteIds()).toEqual(['b', 'a']) // benar-benar tersimpan
    await useFavorites.getState().toggle('a')
    expect(await fav.isFavorite('a')).toBe(false)
  })

  it('load memulihkan favorit tersimpan setelah aplikasi dimulai ulang', async () => {
    const first = await import('./favoritesStore')
    await first.useFavorites.getState().toggle('c')
    restartApp()
    const again = await import('./favoritesStore')
    expect(again.useFavorites.getState().ids).toEqual([])
    await again.useFavorites.getState().load()
    expect(again.useFavorites.getState().ids).toEqual(['c'])
  })

  it('gagal menyimpan: status dikembalikan dan pesan error diberikan', async () => {
    const { useFavorites } = await import('./favoritesStore')
    const result = await useFavorites.getState().toggle('lagu-tidak-ada') // ditolak: lagunya tidak ada
    expect(result).toMatch(/not found/i)
    expect(useFavorites.getState().ids).toEqual([])
  })
})

describe('playlistsStore (memakai fungsi CRUD yang ada)', () => {
  it('create/update/addTracks/move/removeTrack/remove tersimpan dan daftar selalu dimuat ulang', async () => {
    const { usePlaylists } = await import('./playlistsStore')
    const s = () => usePlaylists.getState()
    const p = await s().create('Santai', 'sore', ['a', 'b'])
    expect(s().playlists.map((x) => x.name)).toEqual(['Santai'])
    expect(s().playlists[0].trackIds).toEqual(['a', 'b'])

    await s().update(p.id, { name: 'Santai Sore' })
    expect(s().playlists[0].name).toBe('Santai Sore')

    const res = await s().addTracks(p.id, ['b', 'c', 'hantu'])
    expect(res.added).toEqual(['c'])
    expect(res.skipped.map((x) => x.reason).sort()).toEqual(['duplicate', 'missing'])

    await s().move(p.id, 2, 0)
    expect(s().playlists[0].trackIds).toEqual(['c', 'a', 'b'])
    await s().removeTrack(p.id, 'a')
    expect(s().playlists[0].trackIds).toEqual(['c', 'b'])

    await s().remove(p.id)
    expect(s().playlists).toEqual([])
    expect((await db.getAllTracks()).length).toBe(3) // lagu tidak ikut terhapus
  })

  it('error dari fungsi CRUD diteruskan (mis. nama kosong) tanpa mengubah daftar', async () => {
    const { usePlaylists } = await import('./playlistsStore')
    await expect(usePlaylists.getState().create('   ')).rejects.toThrow(/can’t be empty/i)
    expect(usePlaylists.getState().playlists).toEqual([])
  })
})

describe('playStats (riwayat putar)', () => {
  it('applyPlay: terbaru di depan tanpa duplikat, hitungan bertambah, batas 30', async () => {
    const { applyPlay, emptyStats, RECENT_LIMIT } = await import('./playStats')
    let s = emptyStats()
    for (const id of ['a', 'b', 'a']) s = applyPlay(s, id)
    expect(s.recent).toEqual(['a', 'b'])
    expect(s.counts).toEqual({ a: 2, b: 1 })
    for (let i = 0; i < 50; i++) s = applyPlay(s, `t${i}`)
    expect(s.recent).toHaveLength(RECENT_LIMIT)
  })

  it('tersimpan di database dan pulih setelah restart; tercatat sebelum load tidak hilang', async () => {
    const m = await import('./playStats')
    await m.usePlayStats.getState().load()
    m.usePlayStats.getState().record('a')
    m.usePlayStats.getState().record('b')
    await vi.waitFor(async () => {
      const { kvGet } = await import('./kv')
      expect((await kvGet<{ recent: string[] }>('ui.playStats'))?.recent).toEqual(['b', 'a'])
    })

    restartApp()
    const again = await import('./playStats')
    again.usePlayStats.getState().record('c') // tercatat sebelum load selesai
    await again.usePlayStats.getState().load()
    expect(again.usePlayStats.getState().stats.recent).toEqual(['c', 'b', 'a'])
  })

  it('normalizeStats defensif terhadap data rusak', async () => {
    const { normalizeStats } = await import('./playStats')
    expect(normalizeStats(null)).toEqual({ recent: [], counts: {} })
    expect(normalizeStats({ recent: ['a', 5, 'b'], counts: { a: 2, b: -1, c: 'x' } })).toEqual({ recent: ['a', 'b'], counts: { a: 2 } })
  })
})

describe('kv dan pengaturan inti tidak saling mengganggu', () => {
  it('kunci ui.* tidak mengubah Settings inti, dan saveSettings tidak menghapus kunci ui.*', async () => {
    const { kvGet, kvSet } = await import('./kv')
    const settings = await import('./settings')
    await kvSet('ui.prefs', { audioBadge: false })
    await settings.saveSettings({ theme: 'dark' })
    expect(await kvGet('ui.prefs')).toEqual({ audioBadge: false })
    expect((await settings.loadSettings()).theme).toBe('dark')
  })
})
