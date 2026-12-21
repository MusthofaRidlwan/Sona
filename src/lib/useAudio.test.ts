import { createElement, act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as memoryDb from '../test/memoryDb'
import type { Track } from './db'
import { usePlayer } from './store'
import { useAudio } from './useAudio'

vi.mock('./db', () => import('../test/memoryDb'))

const reactGlobal = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
reactGlobal.IS_REACT_ACT_ENVIRONMENT = true

const track = (id: string, title = `Lagu ${id}`, addedAt = 0): Track => ({
  id,
  title,
  artist: 'Artis',
  album: 'Album',
  duration: 10,
  addedAt,
  file: new Blob([id]),
})

function Harness() {
  const { bind } = useAudio()
  return createElement('audio', bind)
}

let root: Root
let container: HTMLElement
let paused = true
let urlCount = 0
let playMock: ReturnType<typeof vi.fn>
let pauseMock: ReturnType<typeof vi.fn>
let revokeMock: ReturnType<typeof vi.fn>
/** Jika diisi, setiap play() menghasilkan event error dengan kode ini (simulasi file rusak). */
let autoErrorCode: number | null = null

const audioEl = () => container.querySelector('audio')!

function setAudioError(code: number | null) {
  Object.defineProperty(audioEl(), 'error', { configurable: true, get: () => (code ? { code } : null) })
}

async function mount(tracks: Track[]) {
  memoryDb.seed(tracks)
  usePlayer.setState({ tracks })
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => {
    root.render(createElement(Harness))
  })
}

beforeEach(() => {
  memoryDb.reset()
  paused = true
  urlCount = 0
  autoErrorCode = null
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

  vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(() => paused)
  playMock = vi.fn(function (this: HTMLMediaElement) {
    paused = false
    if (autoErrorCode) {
      const el = this
      queueMicrotask(() => {
        Object.defineProperty(el, 'error', { configurable: true, get: () => ({ code: autoErrorCode }) })
        el.dispatchEvent(new Event('error'))
      })
    }
    return Promise.resolve()
  })
  pauseMock = vi.fn(() => {
    paused = true
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(playMock as never)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(pauseMock as never)
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {})
  revokeMock = vi.fn()
  URL.createObjectURL = vi.fn(() => `blob:mock-${++urlCount}`)
  URL.revokeObjectURL = revokeMock as never
})

afterEach(async () => {
  await act(async () => root.unmount())
  container.remove()
  vi.restoreAllMocks()
})

describe('hapus lagu (B2)', () => {
  it('menghapus lagu aktif menghentikan audio, melepas sumber, dan membersihkan state', async () => {
    await mount([track('a', 'A', 2), track('b', 'B', 1)])
    await act(async () => usePlayer.getState().play('a'))
    expect(audioEl().getAttribute('src')).toBe('blob:mock-1')
    expect(paused).toBe(false)

    await act(async () => {
      await usePlayer.getState().remove('a')
    })

    expect(paused).toBe(true) // audio benar-benar berhenti
    expect(audioEl().hasAttribute('src')).toBe(false)
    expect(revokeMock).toHaveBeenCalledWith('blob:mock-1') // object URL dilepas
    const s = usePlayer.getState()
    expect(s.currentId).toBeNull()
    expect(s.playing).toBe(false)
    expect(s.tracks.map((t) => t.id)).toEqual(['b'])
  })

  it('penghapusan lagu aktif gagal: lagu tetap tersimpan, pemutaran dan lagu aktif dipertahankan', async () => {
    await mount([track('a', 'A', 2), track('b', 'B', 1)])
    await act(async () => usePlayer.getState().play('a'))
    const pauseCallsBefore = pauseMock.mock.calls.length
    memoryDb.failDeleteWith(new DOMException('transaksi gagal', 'AbortError'))

    await act(async () => {
      await usePlayer.getState().remove('a')
    })

    expect(paused).toBe(false) // audio tetap berbunyi
    expect(pauseMock.mock.calls.length).toBe(pauseCallsBefore)
    expect(audioEl().getAttribute('src')).toBe('blob:mock-1')
    expect(revokeMock).not.toHaveBeenCalled()
    const s = usePlayer.getState()
    expect(s.currentId).toBe('a')
    expect(s.playing).toBe(true)
    expect(s.tracks.map((t) => t.id).sort()).toEqual(['a', 'b']) // lagu masih ada di library
    expect(s.notice?.kind).toBe('error')
    expect(s.notice?.message).toMatch(/couldn't remove/i)
  })

  it('penghapusan lagu non-aktif yang gagal juga tidak mengganggu pemutaran', async () => {
    await mount([track('a', 'A', 2), track('b', 'B', 1)])
    await act(async () => usePlayer.getState().play('a'))
    memoryDb.failDeleteWith(new Error('gagal'))

    await act(async () => {
      await usePlayer.getState().remove('b')
    })

    expect(paused).toBe(false)
    const s = usePlayer.getState()
    expect(s.currentId).toBe('a')
    expect(s.playing).toBe(true)
    expect(s.tracks).toHaveLength(2)
  })

  it('pengguna pindah lagu selama penghapusan berjalan: lagu baru tidak ikut dihentikan', async () => {
    await mount([track('a', 'A', 2), track('b', 'B', 1)])
    await act(async () => usePlayer.getState().play('a'))

    await act(async () => {
      const removing = usePlayer.getState().remove('a') // penghapusan dimulai saat 'a' aktif
      usePlayer.getState().play('b') // pengguna pindah ke 'b' sebelum penghapusan selesai
      await removing
    })

    const s = usePlayer.getState()
    expect(s.currentId).toBe('b')
    expect(s.playing).toBe(true)
    expect(paused).toBe(false)
    expect(s.tracks.map((t) => t.id)).toEqual(['b'])
  })

  it('menghapus lagu lain tidak mengganggu pemutaran', async () => {
    await mount([track('a', 'A', 2), track('b', 'B', 1)])
    await act(async () => usePlayer.getState().play('a'))
    const pauseCallsBefore = pauseMock.mock.calls.length

    await act(async () => {
      await usePlayer.getState().remove('b')
    })

    expect(paused).toBe(false)
    expect(pauseMock.mock.calls.length).toBe(pauseCallsBefore)
    expect(audioEl().getAttribute('src')).toBe('blob:mock-1')
    expect(revokeMock).not.toHaveBeenCalled()
    const s = usePlayer.getState()
    expect(s.currentId).toBe('a')
    expect(s.playing).toBe(true)
    expect(s.tracks.map((t) => t.id)).toEqual(['a'])
  })
})

describe('error audio (B7)', () => {
  it('file rusak: state diperbarui, pesan jelas, lanjut ke lagu berikutnya', async () => {
    await mount([track('a', 'Rusak', 3), track('b', 'Bagus', 2)])
    await act(async () => usePlayer.getState().play('a'))

    await act(async () => {
      setAudioError(3)
      audioEl().dispatchEvent(new Event('error'))
    })

    let s = usePlayer.getState()
    expect(s.currentId).toBe('b')
    expect(s.playing).toBe(true)
    expect(s.failedIds).toEqual(['a'])
    expect(s.notice?.kind).toBe('error')
    expect(s.notice?.message).toContain('Rusak')
    expect(s.notice?.message).toMatch(/corrupted/i)
    expect(s.notice?.message).toContain('Bagus')

    // Lagu berikutnya benar-benar berbunyi: rangkaian error dianggap selesai.
    await act(async () => {
      setAudioError(null)
      audioEl().dispatchEvent(new Event('playing'))
    })
    s = usePlayer.getState()
    expect(s.failedIds).toEqual([])
  })

  it('codec tidak didukung memberi pesan format', async () => {
    await mount([track('a', 'Lagu FLAC')])
    await act(async () => usePlayer.getState().play('a'))
    await act(async () => {
      setAudioError(4)
      audioEl().dispatchEvent(new Event('error'))
    })
    const s = usePlayer.getState()
    expect(s.playing).toBe(false)
    expect(s.notice?.message).toMatch(/isn't supported/i)
  })

  it('semua lagu rusak: berhenti setelah mencoba tiap lagu sekali, tanpa retry tanpa akhir', async () => {
    await mount([track('a', 'A', 3), track('b', 'B', 2), track('c', 'C', 1)])
    autoErrorCode = 4
    await act(async () => usePlayer.getState().play('a'))
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20))
    })

    const s = usePlayer.getState()
    expect(s.playing).toBe(false)
    expect(s.notice?.message).toMatch(/No other tracks/)
    expect(playMock.mock.calls.length).toBe(3) // a, b, c masing-masing satu kali
  })

  it('error tanpa sumber (elemen sudah dikosongkan) diabaikan', async () => {
    await mount([track('a')])
    await act(async () => {
      setAudioError(4)
      audioEl().dispatchEvent(new Event('error'))
    })
    expect(usePlayer.getState().notice).toBeNull()
  })

  it('play() ditolak NotAllowedError: hanya status playing yang dikembalikan, bukan dianggap file rusak', async () => {
    await mount([track('a')])
    playMock.mockImplementationOnce(() => Promise.reject(new DOMException('blocked', 'NotAllowedError')))
    await act(async () => usePlayer.getState().play('a'))
    const s = usePlayer.getState()
    expect(s.playing).toBe(false)
    expect(s.notice).toBeNull()
    expect(s.failedIds).toEqual([])
  })
})
