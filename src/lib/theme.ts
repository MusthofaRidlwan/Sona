import { accentVars } from './accent'
import type { ThemePreference } from './settings'

export const THEME_CACHE_KEY = 'sona.theme'
export const CANVAS = { light: '#F5F2EC', dark: '#191A18' } as const

export type Mode = 'light' | 'dark'

export function resolveMode(theme: ThemePreference, systemDark: boolean): Mode {
  return theme === 'system' ? (systemDark ? 'dark' : 'light') : theme
}

export const systemPrefersDark = () =>
  typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches

const ACCENT_KEYS = ['--accent-primary', '--accent-strong', '--accent-hover', '--accent-soft', '--on-accent', '--on-strong']

/**
 * Terapkan tema ke dokumen: atribut data-theme (hanya jika dipilih eksplisit; 'system' mengikuti media query CSS),
 * variabel aksen kustom, dan warna bilah browser. Juga menyimpan cache kecil di localStorage supaya
 * skrip di index.html bisa menerapkan tema sebelum render pertama (menghindari kilatan terang/gelap).
 * Sumber kebenaran tema tetap Settings di IndexedDB.
 */
export function applyTheme(theme: ThemePreference, accent: string | null, systemDark = systemPrefersDark()) {
  const root = document.documentElement
  const mode = resolveMode(theme, systemDark)

  if (theme === 'system') root.removeAttribute('data-theme')
  else root.setAttribute('data-theme', theme)

  const vars = accentVars(accent, mode)
  for (const k of ACCENT_KEYS) root.style.removeProperty(k)
  if (vars) for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)

  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', CANVAS[mode])

  try {
    localStorage.setItem(
      THEME_CACHE_KEY,
      JSON.stringify({ theme, light: accentVars(accent, 'light'), dark: accentVars(accent, 'dark') }),
    )
  } catch {
    // localStorage tidak tersedia (mode privat): tidak masalah, hanya cache.
  }
}
