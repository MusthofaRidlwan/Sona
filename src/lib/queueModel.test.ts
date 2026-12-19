import { describe, expect, it } from 'vitest'
import {
  currentTrackId,
  emptyQueue,
  enqueue,
  moveItem,
  normalizeQueue,
  queueNext,
  queuePrev,
  removeAt,
  removeTrack,
  sanitizeQueue,
  selectIndex,
  selectTrack,
  setQueue,
} from './queueModel'

const q = (ids: string[], index: number | null) => ({ trackIds: ids, index })

describe('queueModel: urutan eksplisit', () => {
  it('setQueue menyimpan urutan persis seperti diberikan dan memilih lagu awal', () => {
    const s = setQueue(['c', 'a', 'b'], 1)
    expect(s.trackIds).toEqual(['c', 'a', 'b'])
    expect(currentTrackId(s)).toBe('a')
    expect(setQueue(['a'], 5).index).toBeNull() // di luar batas: tidak ada yang dipilih
    expect(emptyQueue()).toEqual({ trackIds: [], index: null })
  })

  it('enqueue ke akhir dan sebagai "berikutnya" tanpa mengganti lagu aktif', () => {
    const base = q(['a', 'b', 'c'], 1)
    expect(enqueue(base, ['x', 'y'])).toEqual(q(['a', 'b', 'c', 'x', 'y'], 1))
    const next = enqueue(base, ['x', 'y'], 'next')
    expect(next.trackIds).toEqual(['a', 'b', 'x', 'y', 'c'])
    expect(currentTrackId(next)).toBe('b')
  })

  it('selectIndex dan selectTrack memilih lagu aktif; nilai tidak valid diabaikan', () => {
    const base = q(['a', 'b', 'c'], 0)
    expect(selectIndex(base, 2).index).toBe(2)
    expect(selectIndex(base, 9)).toBe(base)
    expect(selectTrack(base, 'c').index).toBe(2)
    expect(selectTrack(base, 'zzz')).toBe(base)
  })
})

describe('queueModel: mengubah urutan', () => {
  it('moveItem memindahkan item dan lagu aktif tetap lagu yang sama', () => {
    const base = q(['a', 'b', 'c', 'd'], 1) // aktif: b
    for (const [from, to] of [[0, 3], [3, 0], [1, 3], [2, 0], [0, 1], [3, 2]]) {
      const moved = moveItem(base, from, to)
      expect(currentTrackId(moved)).toBe('b')
      expect([...moved.trackIds].sort()).toEqual(['a', 'b', 'c', 'd'])
    }
    expect(moveItem(base, 0, 3).trackIds).toEqual(['b', 'c', 'd', 'a'])
    expect(moveItem(base, 9, 0)).toBe(base) // di luar batas
  })
})

describe('queueModel: Next/Previous menurut antrean', () => {
  const base = q(['a', 'b', 'c'], 0)

  it('next maju sesuai urutan antrean, bukan urutan library', () => {
    let s = base
    const seen: (string | null)[] = []
    for (let i = 0; i < 2; i++) {
      s = queueNext(s).queue
      seen.push(currentTrackId(s))
    }
    expect(seen).toEqual(['b', 'c'])
  })

  it('di akhir antrean: ended, kecuali repeat all (kembali ke awal)', () => {
    const last = q(['a', 'b', 'c'], 2)
    expect(queueNext(last, 'off', true)).toEqual({ queue: last, ended: true })
    expect(queueNext(last, 'all', true)).toEqual({ queue: q(['a', 'b', 'c'], 0), ended: false })
  })

  it('repeat one mengulang lagu yang sama hanya saat selesai otomatis; next manual tetap maju', () => {
    const mid = q(['a', 'b', 'c'], 1)
    expect(queueNext(mid, 'one', true)).toEqual({ queue: mid, ended: false })
    expect(queueNext(mid, 'one', false).queue.index).toBe(2)
  })

  it('previous mundur; di lagu pertama tetap kecuali repeat all', () => {
    expect(queuePrev(q(['a', 'b'], 1)).index).toBe(0)
    const first = q(['a', 'b'], 0)
    expect(queuePrev(first)).toBe(first)
    expect(queuePrev(first, 'all').index).toBe(1)
  })

  it('tanpa lagu aktif atau antrean kosong: next tidak memulai sendiri', () => {
    expect(queueNext(q(['a'], null)).ended).toBe(true)
    expect(queueNext(emptyQueue()).ended).toBe(true)
    expect(queuePrev(emptyQueue())).toEqual(emptyQueue())
  })
})

describe('queueModel: track ID yang tidak tersedia', () => {
  it('removeAt di depan lagu aktif menggeser index; lagu aktif tetap sama', () => {
    const s = removeAt(q(['a', 'b', 'c'], 2), 0)
    expect(s.trackIds).toEqual(['b', 'c'])
    expect(currentTrackId(s)).toBe('c')
  })

  it('menghapus lagu aktif: yang menggantikan di posisi sama jadi aktif, atau null jika tak ada lagi', () => {
    expect(currentTrackId(removeAt(q(['a', 'b', 'c'], 1), 1))).toBe('c')
    expect(removeAt(q(['a', 'b', 'c'], 2), 2)).toEqual(q(['a', 'b'], null))
    expect(removeAt(q(['a'], 0), 0)).toEqual(q([], null))
  })

  it('removeTrack membuang semua kemunculan ID', () => {
    const s = removeTrack(q(['a', 'x', 'b', 'x'], 2), 'x') // aktif: b
    expect(s.trackIds).toEqual(['a', 'b'])
    expect(currentTrackId(s)).toBe('b')
  })

  it('sanitizeQueue membuang ID yang tidak ada dan menjaga lagu aktif bila masih ada', () => {
    const s = sanitizeQueue(q(['a', 'gone1', 'b', 'gone2'], 2), new Set(['a', 'b']))
    expect(s.trackIds).toEqual(['a', 'b'])
    expect(currentTrackId(s)).toBe('b')
    const same = q(['a', 'b'], 0)
    expect(sanitizeQueue(same, new Set(['a', 'b']))).toBe(same) // tidak ada perubahan: objek sama
  })

  it('normalizeQueue defensif terhadap data rusak', () => {
    expect(normalizeQueue(null)).toEqual(emptyQueue())
    expect(normalizeQueue('x')).toEqual(emptyQueue())
    expect(normalizeQueue({ trackIds: 'bukan array', index: 0 })).toEqual(emptyQueue())
    expect(normalizeQueue({ trackIds: ['a', 5, '', 'b'], index: 1 })).toEqual(q(['a', 'b'], null)) // posisi lama tak bisa dipercaya
    expect(normalizeQueue({ trackIds: ['a', 'b'], index: 7 })).toEqual(q(['a', 'b'], null))
    expect(normalizeQueue({ trackIds: ['a', 'b'], index: 1 })).toEqual(q(['a', 'b'], 1))
  })
})
