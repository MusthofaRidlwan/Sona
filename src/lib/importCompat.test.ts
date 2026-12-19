// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { resetIndexedDB } from '../test/idb'

vi.mock('music-metadata', () => ({
  parseBlob: vi.fn(async (f: File) => ({
    common: { title: `Judul ${f.name}`, artist: 'Artis', album: 'Album' },
    format: { duration: 42 },
  })),
  selectCover: vi.fn(() => undefined),
}))

const audio = (name: string, body = name) => new File([body], name, { type: 'audio/mpeg' })

let db: typeof import('./db')
let store: typeof import('./store')

beforeEach(async () => {
  resetIndexedDB()
  db = await import('./db')
  store = await import('./store')
  store.usePlayer.setState({ tracks: [], currentId: null, playing: false, importing: null, notice: null, failedIds: [] })
})

describe('kompatibilitas impor & penyimpanan lagu (database sungguhan)', () => {
  it('import lewat store menyimpan lagu, metadata, dan Blob audio ke IndexedDB v2', async () => {
    await store.usePlayer.getState().add([audio('satu.mp3', 'ISI-SATU'), audio('dua.mp3', 'ISI-DUA')])
    const s = store.usePlayer.getState()
    expect(s.importing).toBeNull()
    expect(s.notice).toBeNull()

    const stored = await db.getAllTracks()
    expect(stored.map((t) => t.title).sort()).toEqual(['Judul dua.mp3', 'Judul satu.mp3'])
    const satu = stored.find((t) => t.title === 'Judul satu.mp3')!
    expect(satu).toMatchObject({ artist: 'Artis', album: 'Album', duration: 42 })
    expect(await satu.file.text()).toBe('ISI-SATU')
    expect(s.tracks).toHaveLength(2)
    expect((await db.getDb()).version).toBe(2)
  })

  it('lagu yang diimpor setelah migrasi bisa difavoritkan, dimasukkan ke playlist dan antrean', async () => {
    await store.usePlayer.getState().add([audio('lagu.mp3')])
    const id = store.usePlayer.getState().tracks[0].id
    const { addFavorite, getFavoriteTracks } = await import('./favorites')
    const { createPlaylist, addTracksToPlaylist, getPlaylistTracks } = await import('./playlists')
    const queue = await import('./queue')

    await addFavorite(id)
    const p = await createPlaylist('Baru')
    await addTracksToPlaylist(p.id, [id])
    queue.useQueue.getState().setQueue([id])

    expect((await getFavoriteTracks())[0].id).toBe(id)
    expect((await getPlaylistTracks(p.id))!.tracks[0].id).toBe(id)
    expect(queue.useQueue.getState().trackIds).toEqual([id])
    expect(await db.getAllTracks()).toHaveLength(1) // tidak ada duplikasi lagu/audio
  })

  it('menghapus lagu lewat store membersihkan favorit, playlist, dan antrean di database', async () => {
    await store.usePlayer.getState().add([audio('x.mp3'), audio('y.mp3')])
    const [x, y] = store.usePlayer.getState().tracks.map((t) => t.id)
    const { addFavorite } = await import('./favorites')
    const { createPlaylist, addTracksToPlaylist, getPlaylist } = await import('./playlists')
    const queue = await import('./queue')
    await addFavorite(x)
    const p = await createPlaylist('P')
    await addTracksToPlaylist(p.id, [x, y])
    await queue.saveQueue({ trackIds: [x, y], index: 0 })

    await store.usePlayer.getState().remove(x)

    const raw = await db.getDb()
    expect(await raw.count('favorites')).toBe(0)
    expect((await getPlaylist(p.id))!.trackIds).toEqual([y])
    expect((await queue.loadQueue()).trackIds).toEqual([y])
    expect(store.usePlayer.getState().tracks.map((t) => t.id)).toEqual([y])
  })

  it('kuota penuh saat import tetap dilaporkan dengan benar pada database sungguhan', async () => {
    // Simulasi QuotaExceededError dari penulisan ke IndexedDB sungguhan pada file pertama.
    const raw = await db.getDb()
    const spy = vi.spyOn(raw, 'put').mockRejectedValueOnce(new DOMException('penuh', 'QuotaExceededError'))
    await store.usePlayer.getState().add([audio('p.mp3'), audio('q.mp3')])
    spy.mockRestore()
    const s = store.usePlayer.getState()
    expect(s.importing).toBeNull()
    expect(s.notice?.message).toMatch(/penuh/i)
    expect(s.notice?.message).toMatch(/0 lagu tersimpan, 2 belum tersimpan/)
    expect(await db.getAllTracks()).toHaveLength(0)
  })
})
