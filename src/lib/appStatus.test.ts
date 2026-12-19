import { afterEach, describe, expect, it, vi } from 'vitest'
import { readStorageInfo, storageWarning } from './appStatus'

function setStorage(value: unknown) {
  Object.defineProperty(navigator, 'storage', { configurable: true, value })
}

afterEach(() => {
  Reflect.deleteProperty(navigator, 'storage')
})

describe('persistent storage dan kuota', () => {
  it('browser tanpa Storage API: tidak error, diberi tahu tidak didukung', async () => {
    const info = await readStorageInfo(true)
    expect(info.supported).toBe(false)
    expect(storageWarning(info)?.kind).toBe('unsupported')
  })

  it('persist() ditolak browser: hasil sebenarnya dilaporkan dan ada peringatan', async () => {
    const persist = vi.fn().mockResolvedValue(false)
    setStorage({
      persisted: vi.fn().mockResolvedValue(false),
      persist,
      estimate: vi.fn().mockResolvedValue({ usage: 1e6, quota: 1e9 }),
    })
    const info = await readStorageInfo(true)
    expect(persist).toHaveBeenCalledOnce()
    expect(info.persisted).toBe(false)
    expect(storageWarning(info)?.kind).toBe('not-persisted')
  })

  it('sudah persisten: persist() tidak dipanggil lagi dan tidak ada peringatan', async () => {
    const persist = vi.fn()
    setStorage({
      persisted: vi.fn().mockResolvedValue(true),
      persist,
      estimate: vi.fn().mockResolvedValue({ usage: 1e6, quota: 1e9 }),
    })
    const info = await readStorageInfo(true)
    expect(persist).not.toHaveBeenCalled()
    expect(storageWarning(info)).toBeNull()
  })

  it('storage mendekati penuh: ada peringatan dengan persentase', async () => {
    setStorage({
      persisted: vi.fn().mockResolvedValue(true),
      estimate: vi.fn().mockResolvedValue({ usage: 850, quota: 1000 }),
    })
    const w = storageWarning(await readStorageInfo())
    expect(w?.kind).toBe('near-full')
    expect(w?.message).toContain('85%')
  })

  it('API melempar error: tidak crash, nilai tidak diketahui tidak memicu peringatan palsu', async () => {
    setStorage({
      persisted: vi.fn().mockRejectedValue(new Error('x')),
      estimate: vi.fn().mockRejectedValue(new Error('y')),
    })
    const info = await readStorageInfo(true)
    expect(info).toEqual({ supported: true, persisted: null, usage: null, quota: null })
    expect(storageWarning(info)).toBeNull()
  })
})
