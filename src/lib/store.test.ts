import { beforeEach, describe, expect, it, vi } from 'vitest'
import * as memoryDb from '../test/memoryDb'
import { usePlayer } from './store'

vi.mock('./db', () => import('../test/memoryDb'))
vi.mock('music-metadata', () => ({
  parseBlob: vi.fn(async (f: File) => ({
    common: { title: `Judul ${f.name}`, artist: 'Artis', album: 'Album' },
    format: { duration: 60 },
  })),
  selectCover: vi.fn(() => undefined),
}))

const audioFile = (name: string) => new File(['x'], name, { type: 'audio/mpeg' })
const quotaError = () => new DOMException('Disk penuh', 'QuotaExceededError')

beforeEach(() => {
  memoryDb.reset()
  usePlayer.setState({
    tracks: [],
    currentId: null,
    playing: false,
    shuffle: false,
    repeat: 'off',
    importing: null,
    notice: null,
    failedIds: [],
  })
})

describe('import (B1)', () => {
  it('import berhasil: lagu tampil, status normal, tanpa pesan error', async () => {
    await usePlayer.getState().add([audioFile('a.mp3'), audioFile('b.mp3')])
    const s = usePlayer.getState()
    expect(s.tracks.map((t) => t.title).sort()).toEqual(['Judul a.mp3', 'Judul b.mp3'])
    expect(s.importing).toBeNull()
    expect(s.notice).toBeNull()
  })

  it('kuota penuh: status kembali normal, lagu yang sudah tersimpan tetap tampil, ada pesan jelas', async () => {
    memoryDb.failPutWhen((_t, call) => (call === 2 ? quotaError() : null))
    await usePlayer.getState().add([audioFile('a.mp3'), audioFile('b.mp3'), audioFile('c.mp3')])
    const s = usePlayer.getState()
    expect(s.importing).toBeNull()
    expect(s.tracks).toHaveLength(1)
    expect(s.notice?.kind).toBe('error')
    expect(s.notice?.message).toMatch(/penuh/i)
    expect(s.notice?.message).toMatch(/1 lagu tersimpan, 2 belum tersimpan/)
    expect(memoryDb.putCount()).toBe(2) // file ke-3 tidak dicoba lagi
  })

  it('satu file gagal karena alasan lain: file lain tetap masuk dan nama file yang gagal disebut', async () => {
    memoryDb.failPutWhen((_t, call) => (call === 1 ? new Error('boom') : null))
    await usePlayer.getState().add([audioFile('a.mp3'), audioFile('b.mp3')])
    const s = usePlayer.getState()
    expect(s.importing).toBeNull()
    expect(s.tracks).toHaveLength(1)
    expect(s.notice?.message).toContain('a.mp3')
  })

  it('status importing tetap kembali normal walau memuat ulang library gagal', async () => {
    memoryDb.failNextGetAll()
    await usePlayer.getState().add([audioFile('a.mp3')])
    const s = usePlayer.getState()
    expect(s.importing).toBeNull()
    expect(s.notice?.kind).toBe('error')
    await usePlayer.getState().load() // pulih saat dimuat ulang
    expect(usePlayer.getState().tracks).toHaveLength(1)
  })

  it('file non-audio dilewati dengan pemberitahuan', async () => {
    await usePlayer.getState().add([audioFile('a.mp3'), new File(['x'], 'catatan.txt', { type: 'text/plain' })])
    const s = usePlayer.getState()
    expect(s.tracks).toHaveLength(1)
    expect(s.notice?.message).toMatch(/1 file dilewati/)
  })
})
