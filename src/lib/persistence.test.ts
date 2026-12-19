// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTrack, resetIndexedDB } from '../test/idb'

let db: typeof import('./db')
let player: typeof import('./store')
let queue: typeof import('./queue')
let settings: typeof import('./settings')
let persistence: typeof import('./persistence')

beforeEach(async () => {
  resetIndexedDB()
  db = await import('./db')
  player = await import('./store')
  queue = await import('./queue')
  settings = await import('./settings')
  persistence = await import('./persistence')
})

describe('initPersistence', () => {
  it('memulihkan shuffle & repeat tersimpan ke player, dan menyimpan perubahan berikutnya', async () => {
    await settings.saveSettings({ playback: { shuffle: true, repeat: 'all' } })
    await persistence.initPersistence()
    expect(player.usePlayer.getState()).toMatchObject({ shuffle: true, repeat: 'all' })

    player.usePlayer.getState().toggleShuffle()
    player.usePlayer.getState().cycleRepeat() // all -> one
    await vi.waitFor(async () =>
      expect((await settings.loadSettings()).playback).toEqual({ shuffle: false, repeat: 'one' }),
    )
  })

  it('library yang belum dimuat tidak mengosongkan antrean tersimpan', async () => {
    for (const id of ['a', 'b']) await db.putTrack(makeTrack(id))
    await queue.saveQueue({ trackIds: ['a', 'b'], index: 1 })
    await persistence.initPersistence()
    expect(queue.useQueue.getState()).toMatchObject({ trackIds: ['a', 'b'], index: 1 })
  })

  it('setelah library dimuat/berubah, ID yang sudah tidak ada dibersihkan dari antrean', async () => {
    for (const id of ['a', 'b', 'c']) await db.putTrack(makeTrack(id))
    await queue.saveQueue({ trackIds: ['a', 'b', 'c'], index: 1 })
    await persistence.initPersistence()

    await player.usePlayer.getState().load() // library selesai dimuat: semua ada
    expect(queue.useQueue.getState().trackIds).toEqual(['a', 'b', 'c'])

    await player.usePlayer.getState().remove('b') // lewat store sungguhan + database sungguhan
    expect(queue.useQueue.getState().trackIds).toEqual(['a', 'c'])
    await vi.waitFor(async () => expect((await queue.loadQueue()).trackIds).toEqual(['a', 'c']))
  })

  it('hanya berjalan sekali walau dipanggil berulang (StrictMode)', async () => {
    await persistence.initPersistence()
    await persistence.initPersistence()
    const spy = vi.spyOn(settings.useSettings.getState(), 'update')
    player.usePlayer.getState().toggleShuffle()
    await vi.waitFor(async () => expect((await settings.loadSettings()).playback.shuffle).toBe(true))
    expect(spy.mock.calls.length).toBeLessThanOrEqual(1)
  })
})
