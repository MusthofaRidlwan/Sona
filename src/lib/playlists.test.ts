// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTrack, resetIndexedDB, tickingClock } from '../test/idb'

let db: typeof import('./db')
let pl: typeof import('./playlists')

afterEach(() => vi.restoreAllMocks())

beforeEach(async () => {
  resetIndexedDB()
  db = await import('./db')
  pl = await import('./playlists')
  for (const id of ['a', 'b', 'c', 'd']) await db.putTrack(makeTrack(id))
})

const ids = async (playlistId: string) => (await pl.getPlaylist(playlistId))!.trackIds

describe('Playlist: CRUD', () => {
  it('membuat playlist (nama dirapikan) dan menolak nama kosong', async () => {
    const p = await pl.createPlaylist('  Santai  ', ' untuk sore ')
    expect(p).toMatchObject({ name: 'Santai', description: 'untuk sore', trackIds: [] })
    await expect(pl.createPlaylist('   ')).rejects.toThrow(/tidak boleh kosong/i)
    expect(await pl.listPlaylists()).toHaveLength(1)
  })

  it('mengubah nama dan deskripsi; playlist tak dikenal ditolak', async () => {
    const p = await pl.createPlaylist('Lama')
    const updated = await pl.updatePlaylist(p.id, { name: 'Baru', description: 'ket' })
    expect(updated).toMatchObject({ name: 'Baru', description: 'ket', id: p.id })
    await expect(pl.updatePlaylist(p.id, { name: '' })).rejects.toThrow()
    expect((await pl.getPlaylist(p.id))!.name).toBe('Baru') // gagal validasi: tidak berubah
    await expect(pl.updatePlaylist('nope', { name: 'x' })).rejects.toThrow(/tidak ditemukan/i)
  })

  it('menghapus playlist tidak menghapus lagu atau file audio', async () => {
    const p = await pl.createPlaylist('Hapus aku')
    await pl.addTracksToPlaylist(p.id, ['a', 'b'])
    expect(await pl.deletePlaylist(p.id)).toBe(true)
    expect(await pl.deletePlaylist(p.id)).toBe(false)
    expect(await pl.getPlaylist(p.id)).toBeUndefined()
    const tracks = await db.getAllTracks()
    expect(tracks.map((t) => t.id).sort()).toEqual(['a', 'b', 'c', 'd'])
    expect(await tracks.find((t) => t.id === 'a')!.file.text()).toBe('audio-a')
  })

  it('daftar playlist: yang terakhir diubah di atas', async () => {
    tickingClock()
    const x = await pl.createPlaylist('X')
    const y = await pl.createPlaylist('Y')
    expect((await pl.listPlaylists()).map((p) => p.name)).toEqual(['Y', 'X'])
    await pl.updatePlaylist(x.id, { description: 'diubah' })
    expect((await pl.listPlaylists()).map((p) => p.name)).toEqual(['X', 'Y'])
    expect(y.id).toBeTruthy()
  })
})

describe('Playlist: isi dan urutan lagu', () => {
  it('menambah lagu mempertahankan urutan input; duplikat dan lagu tak ada dilewati dan dilaporkan', async () => {
    const p = await pl.createPlaylist('Isi')
    const r1 = await pl.addTracksToPlaylist(p.id, ['c', 'a'])
    expect(r1.added).toEqual(['c', 'a'])
    const r2 = await pl.addTracksToPlaylist(p.id, ['a', 'hantu', 'b'])
    expect(r2.added).toEqual(['b'])
    expect(r2.skipped).toEqual([
      { id: 'a', reason: 'duplicate' },
      { id: 'hantu', reason: 'missing' },
    ])
    expect(await ids(p.id)).toEqual(['c', 'a', 'b'])
  })

  it('menyimpan hanya track ID, bukan salinan lagu', async () => {
    const p = await pl.createPlaylist('Ref')
    await pl.addTracksToPlaylist(p.id, ['a'])
    const raw = (await (await db.getDb()).get('playlists', p.id))!
    expect(raw.trackIds).toEqual(['a'])
    expect(Object.keys(raw).sort()).toEqual(['createdAt', 'description', 'id', 'name', 'trackIds', 'updatedAt'])
  })

  it('menghapus lagu dari playlist (lagunya tetap ada di library)', async () => {
    const p = await pl.createPlaylist('Keluarkan')
    await pl.addTracksToPlaylist(p.id, ['a', 'b', 'c'])
    expect(await pl.removeTrackFromPlaylist(p.id, 'b')).toBe(true)
    expect(await pl.removeTrackFromPlaylist(p.id, 'b')).toBe(false)
    expect(await ids(p.id)).toEqual(['a', 'c'])
    expect((await db.getAllTracks()).map((t) => t.id)).toContain('b')
  })

  it('memindahkan lagu mengatur ulang urutan; posisi tidak valid ditolak tanpa mengubah apa pun', async () => {
    const p = await pl.createPlaylist('Urut')
    await pl.addTracksToPlaylist(p.id, ['a', 'b', 'c', 'd'])
    await pl.moveTrackInPlaylist(p.id, 0, 2)
    expect(await ids(p.id)).toEqual(['b', 'c', 'a', 'd'])
    await pl.moveTrackInPlaylist(p.id, 3, 0)
    expect(await ids(p.id)).toEqual(['d', 'b', 'c', 'a'])
    await expect(pl.moveTrackInPlaylist(p.id, 0, 9)).rejects.toThrow(/tidak valid/i)
    await expect(pl.moveTrackInPlaylist(p.id, -1, 1)).rejects.toThrow()
    expect(await ids(p.id)).toEqual(['d', 'b', 'c', 'a'])
  })

  it('setPlaylistOrder menerima permutasi isi yang sama dan menolak yang menghilangkan/menambah lagu', async () => {
    const p = await pl.createPlaylist('Susun')
    await pl.addTracksToPlaylist(p.id, ['a', 'b', 'c'])
    await pl.setPlaylistOrder(p.id, ['c', 'a', 'b'])
    expect(await ids(p.id)).toEqual(['c', 'a', 'b'])
    await expect(pl.setPlaylistOrder(p.id, ['c', 'a'])).rejects.toThrow() // lagu hilang
    await expect(pl.setPlaylistOrder(p.id, ['c', 'a', 'b', 'd'])).rejects.toThrow() // lagu asing
    await expect(pl.setPlaylistOrder(p.id, ['c', 'c', 'a'])).rejects.toThrow() // duplikat
    expect(await ids(p.id)).toEqual(['c', 'a', 'b'])
  })

  it('getPlaylistTracks mengembalikan lagu sesuai urutan playlist', async () => {
    const p = await pl.createPlaylist('Baca')
    await pl.addTracksToPlaylist(p.id, ['d', 'a', 'c'])
    const r = (await pl.getPlaylistTracks(p.id))!
    expect(r.tracks.map((t) => t.id)).toEqual(['d', 'a', 'c'])
    expect(r.missingIds).toEqual([])
    expect(await pl.getPlaylistTracks('nope')).toBeUndefined()
  })
})

describe('Playlist: referensi lagu yang tidak tersedia', () => {
  it('menghapus lagu dari library otomatis mengeluarkannya dari semua playlist', async () => {
    const p1 = await pl.createPlaylist('P1')
    const p2 = await pl.createPlaylist('P2')
    await pl.addTracksToPlaylist(p1.id, ['a', 'b', 'c'])
    await pl.addTracksToPlaylist(p2.id, ['b', 'd'])
    await db.deleteTrack('b')
    expect(await ids(p1.id)).toEqual(['a', 'c'])
    expect(await ids(p2.id)).toEqual(['d'])
  })

  it('ID basi di playlist (data rusak) dilewati dan dilaporkan di missingIds, tanpa error', async () => {
    const p = await pl.createPlaylist('Basi')
    await pl.addTracksToPlaylist(p.id, ['a', 'b'])
    const raw = await db.getDb()
    await raw.put('playlists', { ...(await raw.get('playlists', p.id))!, trackIds: ['a', 'hantu', 'b'] })
    const r = (await pl.getPlaylistTracks(p.id))!
    expect(r.tracks.map((t) => t.id)).toEqual(['a', 'b'])
    expect(r.missingIds).toEqual(['hantu'])
  })

  it('penghapusan lagu yang gagal di tengah jalan membatalkan SEMUANYA (track, favorit, playlist tetap utuh)', async () => {
    const { addFavorite } = await import('./favorites')
    const p = await pl.createPlaylist('Atomik')
    await pl.addTracksToPlaylist(p.id, ['a', 'b'])
    await addFavorite('a')
    await (await db.getDb()).put('queue', { id: 'main', trackIds: ['a', 'b'], index: 0, updatedAt: 1 })

    // Paksa error JavaScript SETELAH track/favorit/playlist sudah dihapus di dalam transaksi (saat membersihkan antrean).
    vi.resetModules()
    vi.doMock('./queueModel', async (orig) => ({
      ...(await orig<typeof import('./queueModel')>()),
      removeTrack: () => {
        throw new Error('gagal membersihkan antrean')
      },
    }))
    const failing = await import('./db')
    await expect(failing.deleteTrack('a')).rejects.toThrow(/gagal membersihkan antrean/)
    vi.doUnmock('./queueModel')

    const raw = await failing.getDb()
    expect(await raw.getKey('tracks', 'a')).toBe('a') // lagu tidak ikut terhapus
    expect(await raw.getKey('favorites', 'a')).toBe('a') // favorit utuh
    expect((await raw.get('playlists', p.id))!.trackIds).toEqual(['a', 'b']) // playlist utuh
    expect((await raw.get('queue', 'main'))!.trackIds).toEqual(['a', 'b']) // antrean utuh
  })
})
