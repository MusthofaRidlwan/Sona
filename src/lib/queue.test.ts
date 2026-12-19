// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeTrack, resetIndexedDB, restartApp } from '../test/idb'

let db: typeof import('./db')
let q: typeof import('./queue')

beforeEach(async () => {
  resetIndexedDB()
  db = await import('./db')
  q = await import('./queue')
  // Library sengaja berurutan berbeda dari antrean yang akan diuji (urut addedAt: e, d, c, b, a).
  for (const [i, id] of ['a', 'b', 'c', 'd', 'e'].entries()) await db.putTrack(makeTrack(id, { addedAt: 1000 + i }))
})

const stored = async () => q.loadQueue()
const settle = (check: () => Promise<void>) => vi.waitFor(check)

describe('Queue: independen dari Library', () => {
  it('urutan antrean eksplisit tidak mengikuti urutan library', async () => {
    const libraryOrder = (await db.getAllTracks()).map((t) => t.id)
    expect(libraryOrder).toEqual(['e', 'd', 'c', 'b', 'a'])

    q.useQueue.getState().setQueue(['b', 'e', 'a'], 0)
    const s = q.useQueue.getState()
    expect(s.trackIds).toEqual(['b', 'e', 'a'])
    expect(s.index).toBe(0)
    // Library diurutkan/diubah: antrean tidak ikut berubah.
    await db.putTrack(makeTrack('f', { addedAt: 9999 }))
    expect((await db.getAllTracks())[0].id).toBe('f')
    expect(q.useQueue.getState().trackIds).toEqual(['b', 'e', 'a'])
  })

  it('Next/Previous mengikuti urutan antrean', () => {
    const { useQueue } = q
    useQueue.getState().setQueue(['c', 'a', 'e'], 0)
    expect(useQueue.getState().next()).toBe(true)
    expect(q.selectCurrentQueueId(useQueue.getState())).toBe('a')
    useQueue.getState().next()
    expect(q.selectCurrentQueueId(useQueue.getState())).toBe('e')
    expect(useQueue.getState().next()).toBe(false) // ujung antrean
    useQueue.getState().prev()
    expect(q.selectCurrentQueueId(useQueue.getState())).toBe('a')
  })

  it('menambah, menghapus, memindah, dan memilih lagu', () => {
    const { useQueue } = q
    useQueue.getState().setQueue(['a', 'b', 'c'], 1) // aktif: b
    useQueue.getState().enqueue(['d'])
    useQueue.getState().enqueue(['e'], 'next')
    expect(useQueue.getState().trackIds).toEqual(['a', 'b', 'e', 'c', 'd'])
    useQueue.getState().move(4, 0)
    expect(useQueue.getState().trackIds).toEqual(['d', 'a', 'b', 'e', 'c'])
    expect(q.selectCurrentQueueId(useQueue.getState())).toBe('b') // lagu aktif tetap b
    useQueue.getState().removeAt(0)
    useQueue.getState().selectTrack('c')
    expect(useQueue.getState().trackIds).toEqual(['a', 'b', 'e', 'c'])
    expect(q.selectCurrentQueueId(useQueue.getState())).toBe('c')
    useQueue.getState().removeTrack('c') // lagu aktif dihapus: digantikan item di posisi sama, atau null
    expect(useQueue.getState().index).toBeNull()
    useQueue.getState().clear()
    expect(useQueue.getState().trackIds).toEqual([])
  })
})

describe('Queue: persistensi', () => {
  it('antrean dan lagu aktif tersimpan dan pulih setelah aplikasi dimulai ulang', async () => {
    q.useQueue.getState().setQueue(['c', 'a', 'e'], 2)
    await settle(async () => expect(await stored()).toEqual({ trackIds: ['c', 'a', 'e'], index: 2 }))

    restartApp()
    const fresh = await import('./queue')
    expect(fresh.useQueue.getState().trackIds).toEqual([]) // belum dimuat
    await fresh.useQueue.getState().load()
    expect(fresh.useQueue.getState()).toMatchObject({ trackIds: ['c', 'a', 'e'], index: 2, loaded: true })
  })

  it('perubahan beruntun disimpan berurutan; hasil akhir = state terakhir', async () => {
    const s = q.useQueue.getState()
    s.setQueue(['a', 'b'], 0)
    s.enqueue(['c'])
    s.move(2, 0)
    s.selectIndex(1)
    await settle(async () => expect(await stored()).toEqual({ trackIds: ['c', 'a', 'b'], index: 1 }))
  })
})

describe('Queue: track ID yang tidak tersedia', () => {
  it('memuat antrean menyaring ID yang lagunya sudah tidak ada, dan lagu aktif tetap benar', async () => {
    const raw = await db.getDb()
    await raw.put('queue', { id: 'main', trackIds: ['a', 'hantu', 'b', 'hantu2', 'c'], index: 2, updatedAt: 1 })
    const loaded = await q.loadQueue()
    expect(loaded.trackIds).toEqual(['a', 'b', 'c'])
    expect(loaded.trackIds[loaded.index!]).toBe('b')
    expect(await raw.get('queue', 'main')).toMatchObject({ trackIds: ['a', 'hantu', 'b', 'hantu2', 'c'] }) // pembacaan tidak menulis
  })

  it('menghapus lagu dari library juga membersihkan antrean tersimpan dan menggeser lagu aktif', async () => {
    await q.saveQueue({ trackIds: ['a', 'b', 'c', 'd'], index: 2 }) // aktif: c
    await db.deleteTrack('a')
    expect(await stored()).toEqual({ trackIds: ['b', 'c', 'd'], index: 1 })
    await db.deleteTrack('c') // lagu aktif dihapus -> digantikan 'd' di posisi yang sama
    expect(await stored()).toEqual({ trackIds: ['b', 'd'], index: 1 })
  })

  it('sanitize() pada store membuang ID tak tersedia dan menyimpannya', async () => {
    q.useQueue.getState().setQueue(['a', 'b', 'c'], 1)
    q.useQueue.getState().sanitize(new Set(['a', 'c']))
    expect(q.useQueue.getState().trackIds).toEqual(['a', 'c'])
    await settle(async () => expect((await stored()).trackIds).toEqual(['a', 'c']))
  })

  it('data antrean tersimpan yang rusak tidak membuat crash', async () => {
    const raw = await db.getDb()
    await raw.put('queue', { id: 'main', trackIds: 'bukan-array', index: 'x', updatedAt: 1 } as never)
    expect(await q.loadQueue()).toEqual({ trackIds: [], index: null })
  })
})
