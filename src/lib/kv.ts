import { getDb } from './db'

// Penyimpanan kunci-nilai kecil untuk preferensi UI, memakai store `settings` yang sudah ada
// (tanpa mengubah skema). Kunci dipisah dengan prefiks `ui.` dari kunci Settings inti
// (theme, accentColor, playback) yang dikelola settings.ts.

export async function kvGet<T>(key: string): Promise<T | undefined> {
  const db = await getDb()
  const row = await db.get('settings', key)
  return row?.value as T | undefined
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  const db = await getDb()
  await db.put('settings', { key, value, updatedAt: Date.now() })
}
