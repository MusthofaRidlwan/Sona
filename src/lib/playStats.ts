import { create } from 'zustand'
import { kvGet, kvSet } from './kv'

export interface PlayStats {
  /** ID lagu yang terakhir diputar, terbaru di depan (tanpa duplikat). */
  recent: string[]
  counts: Record<string, number>
}

const KEY = 'ui.playStats'
export const RECENT_LIMIT = 30

export const emptyStats = (): PlayStats => ({ recent: [], counts: {} })

export function applyPlay(stats: PlayStats, id: string): PlayStats {
  return {
    recent: [id, ...stats.recent.filter((r) => r !== id)].slice(0, RECENT_LIMIT),
    counts: { ...stats.counts, [id]: (stats.counts[id] ?? 0) + 1 },
  }
}

/** Bentuk statistik valid dari data mentah (data rusak diganti nilai kosong). */
export function normalizeStats(raw: unknown): PlayStats {
  if (!raw || typeof raw !== 'object') return emptyStats()
  const r = raw as { recent?: unknown; counts?: unknown }
  const recent = Array.isArray(r.recent) ? r.recent.filter((x): x is string => typeof x === 'string').slice(0, RECENT_LIMIT) : []
  const counts: Record<string, number> = {}
  if (r.counts && typeof r.counts === 'object') {
    for (const [k, v] of Object.entries(r.counts as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v) && v > 0) counts[k] = Math.floor(v)
    }
  }
  return { recent, counts }
}

interface PlayStatsState {
  stats: PlayStats
  loaded: boolean
  load: () => Promise<void>
  record: (id: string) => void
}

let saving: Promise<void> = Promise.resolve()

export const usePlayStats = create<PlayStatsState>((set, get) => ({
  stats: emptyStats(),
  loaded: false,
  load: async () => {
    const stored = normalizeStats(await kvGet(KEY))
    // Putaran yang tercatat sebelum pemuatan selesai tidak boleh hilang.
    const current = get().stats
    const merged = current.recent.reduceRight((acc, id) => applyPlay(acc, id), stored)
    set({ stats: merged, loaded: true })
  },
  record: (id) => {
    const stats = applyPlay(get().stats, id)
    set({ stats })
    if (!get().loaded) return // disimpan setelah load() menggabungkan data tersimpan
    saving = saving.then(() => kvSet(KEY, stats)).catch((e) => console.warn('Riwayat putar gagal disimpan.', e))
  },
}))
