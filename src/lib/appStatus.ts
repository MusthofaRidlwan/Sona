import { create } from 'zustand'
import { formatBytes } from './format'

export interface StorageInfo {
  /** false jika browser tidak punya Storage API sama sekali. */
  supported: boolean
  /** null = tidak diketahui (API tidak ada atau gagal dibaca). */
  persisted: boolean | null
  usage: number | null
  quota: number | null
}

interface AppStatus {
  updateReady: boolean
  storage: StorageInfo | null
  setUpdateReady: (v: boolean) => void
  setStorage: (s: StorageInfo) => void
}

export const useAppStatus = create<AppStatus>((set) => ({
  updateReady: false,
  storage: null,
  setUpdateReady: (updateReady) => set({ updateReady }),
  setStorage: (storage) => set({ storage }),
}))

/**
 * Baca status storage. Jika requestPersist true dan belum persisten, minta persistence.
 * Hasilnya tidak diasumsikan berhasil: browser boleh menolak tanpa menampilkan apa pun.
 */
export async function readStorageInfo(requestPersist = false): Promise<StorageInfo> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
  if (!storage) return { supported: false, persisted: null, usage: null, quota: null }

  let persisted: boolean | null = null
  try {
    if (typeof storage.persisted === 'function') persisted = await storage.persisted()
    if (requestPersist && persisted !== true && typeof storage.persist === 'function') {
      persisted = await storage.persist()
    }
  } catch {
    // Browser menolak atau API gagal: biarkan sesuai nilai terakhir yang terbaca.
  }

  let usage: number | null = null
  let quota: number | null = null
  try {
    if (typeof storage.estimate === 'function') {
      const e = await storage.estimate()
      usage = e.usage ?? null
      quota = e.quota ?? null
    }
  } catch {
    // estimate() tidak tersedia atau gagal: usage/quota tetap null.
  }

  return { supported: true, persisted, usage, quota }
}

export async function refreshStorage(requestPersist = false) {
  useAppStatus.getState().setStorage(await readStorageInfo(requestPersist))
}

export const NEAR_FULL_RATIO = 0.8

export interface StorageWarning {
  kind: 'near-full' | 'not-persisted' | 'unsupported'
  message: string
}

/** Tentukan peringatan storage yang perlu ditampilkan. Tidak pernah menghapus apa pun. */
export function storageWarning(info: StorageInfo | null): StorageWarning | null {
  if (!info) return null
  if (!info.supported) {
    return {
      kind: 'unsupported',
      message: 'Browser ini tidak menyediakan info penyimpanan, jadi kapasitas tidak bisa dipantau. Simpan cadangan file musikmu di tempat lain.',
    }
  }
  if (info.usage != null && info.quota && info.usage / info.quota >= NEAR_FULL_RATIO) {
    const pct = Math.round((info.usage / info.quota) * 100)
    return {
      kind: 'near-full',
      message: `Penyimpanan aplikasi hampir penuh (${pct}%: ${formatBytes(info.usage)} dari ${formatBytes(info.quota)}). Hapus beberapa lagu atau kosongkan ruang di perangkat sebelum menambah lagu.`,
    }
  }
  if (info.persisted === false) {
    return {
      kind: 'not-persisted',
      message: 'Browser belum menjamin penyimpanan permanen. Library bisa dihapus otomatis saat ruang perangkat menipis. Memasang aplikasi ke layar utama biasanya membantu.',
    }
  }
  return null
}
