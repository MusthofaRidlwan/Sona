import { create } from 'zustand'
import { getDb } from './db'
import type { QueueRepeat } from './queueModel'

export type ThemePreference = 'system' | 'light' | 'dark'

export interface Settings {
  theme: ThemePreference
  /** Warna aksen kustom dalam format #rrggbb, atau null untuk warna bawaan. */
  accentColor: string | null
  playback: {
    shuffle: boolean
    repeat: QueueRepeat
  }
}

export interface SettingsPatch {
  theme?: ThemePreference
  accentColor?: string | null
  playback?: Partial<Settings['playback']>
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'system',
  accentColor: null,
  playback: { shuffle: false, repeat: 'off' },
}

const THEMES: readonly ThemePreference[] = ['system', 'light', 'dark']
const REPEATS: readonly QueueRepeat[] = ['off', 'all', 'one']
const HEX = /^#[0-9a-f]{6}$/i

/** Bentuk Settings valid dari data mentah; nilai yang rusak atau hilang diganti nilai bawaan. */
export function normalizeSettings(raw: { theme?: unknown; accentColor?: unknown; playback?: unknown } = {}): Settings {
  const pb = raw.playback && typeof raw.playback === 'object' ? (raw.playback as Record<string, unknown>) : {}
  return {
    theme: THEMES.includes(raw.theme as ThemePreference) ? (raw.theme as ThemePreference) : DEFAULT_SETTINGS.theme,
    accentColor: typeof raw.accentColor === 'string' && HEX.test(raw.accentColor) ? raw.accentColor.toLowerCase() : null,
    playback: {
      shuffle: typeof pb.shuffle === 'boolean' ? pb.shuffle : DEFAULT_SETTINGS.playback.shuffle,
      repeat: REPEATS.includes(pb.repeat as QueueRepeat) ? (pb.repeat as QueueRepeat) : DEFAULT_SETTINGS.playback.repeat,
    },
  }
}

/** Tolak nilai tidak valid pada penulisan (pembacaan tetap toleran lewat normalizeSettings). */
function validatePatch(patch: SettingsPatch) {
  if (patch.theme !== undefined && !THEMES.includes(patch.theme)) throw new Error('Pilihan tema tidak valid.')
  if (patch.accentColor != null && !HEX.test(patch.accentColor)) throw new Error('Warna aksen harus berformat #rrggbb.')
  const pb = patch.playback
  if (pb?.shuffle !== undefined && typeof pb.shuffle !== 'boolean') throw new Error('Pengaturan shuffle tidak valid.')
  if (pb?.repeat !== undefined && !REPEATS.includes(pb.repeat)) throw new Error('Pengaturan repeat tidak valid.')
}

export async function loadSettings(): Promise<Settings> {
  const db = await getDb()
  const rows = await db.getAll('settings')
  const raw: Record<string, unknown> = {}
  for (const row of rows) if (row && typeof row.key === 'string') raw[row.key] = row.value
  return normalizeSettings(raw)
}

/** Gabungkan patch ke pengaturan tersimpan dan tulis dalam satu transaksi. Mengembalikan pengaturan terbaru. */
export async function saveSettings(patch: SettingsPatch): Promise<Settings> {
  validatePatch(patch)
  const db = await getDb()
  const tx = db.transaction('settings', 'readwrite')
  const rows = await tx.store.getAll()
  const raw: Record<string, unknown> = {}
  for (const row of rows) if (row && typeof row.key === 'string') raw[row.key] = row.value
  const current = normalizeSettings(raw)
  const next: Settings = {
    theme: patch.theme ?? current.theme,
    accentColor: patch.accentColor === undefined ? current.accentColor : patch.accentColor === null ? null : patch.accentColor.toLowerCase(),
    playback: { ...current.playback, ...patch.playback },
  }
  const now = Date.now()
  await Promise.all([
    tx.store.put({ key: 'theme', value: next.theme, updatedAt: now }),
    tx.store.put({ key: 'accentColor', value: next.accentColor, updatedAt: now }),
    tx.store.put({ key: 'playback', value: next.playback, updatedAt: now }),
  ])
  await tx.done
  return next
}

interface SettingsState {
  settings: Settings
  loaded: boolean
  load: () => Promise<void>
  update: (patch: SettingsPatch) => Promise<void>
}

export const useSettings = create<SettingsState>((set) => ({
  settings: DEFAULT_SETTINGS,
  loaded: false,
  load: async () => {
    set({ settings: await loadSettings(), loaded: true })
  },
  update: async (patch) => {
    set({ settings: await saveSettings(patch) })
  },
}))
