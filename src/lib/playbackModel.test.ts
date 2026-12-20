import { describe, expect, it } from 'vitest'
import { PREVIOUS_RESTART_SECONDS, resolveNext, resolvePrev, type PlaybackContext } from './playbackModel'

const ctx = (over: Partial<PlaybackContext> & { ids?: string[]; index?: number | null }): PlaybackContext => {
  const ids = over.ids ?? ['a', 'b', 'c']
  return {
    queue: { trackIds: ids, index: over.index === undefined ? 0 : over.index },
    repeat: 'off',
    shuffle: false,
    available: new Set(ids),
    cycle: [],
    history: [],
    ...over,
  }
}

/** RNG deterministik (LCG) supaya tes acak tidak flaky. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296
  return seed / 4294967296
}

describe('resolveNext: linear mengikuti antrean', () => {
  it('maju satu per satu menurut urutan antrean', () => {
    expect(resolveNext(ctx({ index: 0 }), false)).toEqual({ kind: 'go', index: 1 })
    expect(resolveNext(ctx({ index: 1 }), true)).toEqual({ kind: 'go', index: 2 })
  })

  it('dari kondisi belum ada lagu aktif: mulai dari item pertama', () => {
    expect(resolveNext(ctx({ index: null }), false)).toEqual({ kind: 'go', index: 0 })
  })

  it('Repeat Off: selesai sendiri di lagu terakhir -> berhenti; Next manual kembali ke awal (perilaku V1)', () => {
    expect(resolveNext(ctx({ index: 2, repeat: 'off' }), true)).toEqual({ kind: 'stop', reason: 'end' })
    expect(resolveNext(ctx({ index: 2, repeat: 'off' }), false)).toEqual({ kind: 'go', index: 0 })
  })

  it('Repeat All: setelah lagu terakhir kembali ke awal antrean', () => {
    expect(resolveNext(ctx({ index: 2, repeat: 'all' }), true)).toEqual({ kind: 'go', index: 0 })
  })

  it('Repeat One: selesai sendiri mengulang lagu yang sama; Next manual tetap pindah lagu', () => {
    expect(resolveNext(ctx({ index: 1, repeat: 'one' }), true)).toEqual({ kind: 'replay' })
    expect(resolveNext(ctx({ index: 1, repeat: 'one' }), false)).toEqual({ kind: 'go', index: 2 })
  })

  it('antrean satu lagu: Repeat All mengulang lagu yang sama, Repeat Off berhenti', () => {
    const one = { ids: ['a'], index: 0 }
    expect(resolveNext(ctx({ ...one, repeat: 'all' }), true)).toEqual({ kind: 'go', index: 0 })
    expect(resolveNext(ctx({ ...one, repeat: 'off' }), true)).toEqual({ kind: 'stop', reason: 'end' })
  })

  it('antrean kosong: berhenti tanpa error', () => {
    expect(resolveNext(ctx({ ids: [], index: null }), false)).toEqual({ kind: 'stop', reason: 'empty' })
    expect(resolveNext(ctx({ ids: [], index: null, shuffle: true }), true)).toEqual({ kind: 'stop', reason: 'empty' })
  })

  it('lagu yang tidak tersedia dilewati; jika semuanya tidak tersedia, berhenti dengan alasan jelas', () => {
    const c = ctx({ ids: ['a', 'ghost', 'b'], index: 0, available: new Set(['a', 'b']) })
    expect(resolveNext(c, false)).toEqual({ kind: 'go', index: 2 })
    expect(resolveNext(ctx({ ids: ['x', 'y'], index: 0, available: new Set() }), false)).toEqual({
      kind: 'stop',
      reason: 'unavailable',
    })
  })

  it('Repeat Off + sisa lagu setelah lagu aktif semuanya tidak tersedia: dianggap akhir antrean', () => {
    const c = ctx({ ids: ['a', 'ghost'], index: 0, available: new Set(['a']), repeat: 'off' })
    expect(resolveNext(c, true)).toEqual({ kind: 'stop', reason: 'end' })
  })
})

describe('resolveNext: shuffle', () => {
  it('tidak pernah langsung memilih lagu yang sama, apa pun nilai RNG-nya', () => {
    const ids = ['a', 'b', 'c', 'd']
    for (const rng of [() => 0, () => 0.999999, () => 0.5, seeded(7)]) {
      for (let cur = 0; cur < ids.length; cur++) {
        for (const auto of [true, false]) {
          const r = resolveNext(ctx({ ids, index: cur, shuffle: true, repeat: 'all', cycle: [ids[cur]], rng }), auto)
          expect(r.kind).toBe('go')
          if (r.kind === 'go') expect(r.index).not.toBe(cur)
        }
      }
    }
  })

  it('satu siklus memutar setiap lagu tepat sekali sebelum ada yang diulang', () => {
    const ids = ['a', 'b', 'c', 'd', 'e']
    const rng = seeded(42)
    let index = 0
    let cycle = [ids[0]]
    const seen = [ids[0]]
    for (let i = 0; i < ids.length - 1; i++) {
      const r = resolveNext(ctx({ ids, index, shuffle: true, repeat: 'off', cycle, rng }), true)
      expect(r.kind).toBe('go')
      if (r.kind !== 'go') return
      expect(r.newCycle).toBeUndefined()
      index = r.index
      cycle = [...cycle, ids[index]]
      seen.push(ids[index])
    }
    expect([...seen].sort()).toEqual(ids) // semua lagu, masing-masing sekali
  })

  it('siklus habis: Repeat Off berhenti, Repeat All memulai siklus baru tanpa langsung mengulang lagu aktif', () => {
    const ids = ['a', 'b', 'c']
    const done = ctx({ ids, index: 1, shuffle: true, cycle: ['a', 'c', 'b'], rng: seeded(3) })
    expect(resolveNext({ ...done, repeat: 'off' }, true)).toEqual({ kind: 'stop', reason: 'end' })
    const again = resolveNext({ ...done, repeat: 'all' }, true)
    expect(again.kind).toBe('go')
    if (again.kind === 'go') {
      expect(again.newCycle).toBe(true)
      expect(again.index).not.toBe(1)
    }
  })

  it('Next manual saat siklus habis tetap memilih lagu lain (tidak mentok)', () => {
    const r = resolveNext(ctx({ ids: ['a', 'b'], index: 0, shuffle: true, repeat: 'off', cycle: ['a', 'b'] }), false)
    expect(r).toMatchObject({ kind: 'go', index: 1, newCycle: true })
  })

  it('Repeat One + selesai sendiri tetap mengulang lagu yang sama walau Shuffle aktif', () => {
    expect(resolveNext(ctx({ index: 1, shuffle: true, repeat: 'one' }), true)).toEqual({ kind: 'replay' })
  })

  it('hanya satu lagu tersedia: ulangi (manual/All) atau berhenti (Off, selesai sendiri)', () => {
    const base = { ids: ['a'], index: 0, shuffle: true, cycle: ['a'] }
    expect(resolveNext(ctx({ ...base, repeat: 'all' }), true)).toEqual({ kind: 'replay' })
    expect(resolveNext(ctx({ ...base, repeat: 'off' }), true)).toEqual({ kind: 'stop', reason: 'end' })
    expect(resolveNext(ctx({ ...base, repeat: 'off' }), false)).toEqual({ kind: 'replay' })
  })

  it('melewati lagu yang tidak tersedia', () => {
    const c = ctx({ ids: ['a', 'ghost', 'b'], index: 0, shuffle: true, available: new Set(['a', 'b']), cycle: ['a'], rng: () => 0 })
    expect(resolveNext(c, true)).toEqual({ kind: 'go', index: 2 })
  })
})

describe('resolvePrev', () => {
  it(`lagu berjalan > ${PREVIOUS_RESTART_SECONDS} detik: Previous mengulang lagu saat ini`, () => {
    expect(resolvePrev(ctx({ index: 1 }), 3.01)).toEqual({ kind: 'restart' })
    expect(resolvePrev(ctx({ index: 1 }), 120)).toEqual({ kind: 'restart' })
  })

  it('tepat 3 detik atau kurang: pindah ke lagu sebelumnya di antrean', () => {
    expect(resolvePrev(ctx({ index: 1 }), 3)).toEqual({ kind: 'go', index: 0 })
    expect(resolvePrev(ctx({ index: 2 }), 0)).toEqual({ kind: 'go', index: 1 })
  })

  it('di lagu pertama: Repeat All lompat ke terakhir, selain itu mengulang lagu ini', () => {
    expect(resolvePrev(ctx({ index: 0, repeat: 'all' }), 1)).toEqual({ kind: 'go', index: 2 })
    expect(resolvePrev(ctx({ index: 0, repeat: 'off' }), 1)).toEqual({ kind: 'restart' })
    expect(resolvePrev(ctx({ index: 0, repeat: 'one' }), 1)).toEqual({ kind: 'restart' })
  })

  it('Shuffle: kembali ke lagu yang diputar sebelumnya (riwayat), bukan lagu sebelumnya di antrean', () => {
    const c = ctx({ ids: ['a', 'b', 'c', 'd'], index: 3, shuffle: true, history: ['c', 'a', 'd'] })
    expect(resolvePrev(c, 1)).toEqual({ kind: 'go', index: 0, historyLength: 2 }) // 'a', riwayat dipotong sampai 'a'
  })

  it('Shuffle tanpa riwayat sebelumnya: mengulang lagu ini', () => {
    expect(resolvePrev(ctx({ index: 1, shuffle: true, history: ['b'] }), 1)).toEqual({ kind: 'restart' })
  })

  it('antrean kosong / semuanya tidak tersedia: berhenti tanpa error', () => {
    expect(resolvePrev(ctx({ ids: [], index: null }), 0)).toEqual({ kind: 'stop', reason: 'empty' })
    expect(resolvePrev(ctx({ ids: ['x'], index: 0, available: new Set() }), 0)).toEqual({ kind: 'stop', reason: 'unavailable' })
  })

  it('melewati lagu sebelumnya yang tidak tersedia', () => {
    const c = ctx({ ids: ['a', 'ghost', 'b'], index: 2, available: new Set(['a', 'b']) })
    expect(resolvePrev(c, 0)).toEqual({ kind: 'go', index: 0 })
  })
})
