// Turunan token aksen untuk warna kustom. Aksen bawaan (Sage) memakai token CSS dari desain apa adanya;
// fungsi ini hanya dipakai untuk pilihan warna lain dan menjaga kontras teks tetap >= 4.5:1.

export const CANVAS_LIGHT = '#f5f2ec'
export const SURFACE_DARK = '#252622'
const INK_DARK = '#191a18'
const WHITE = '#ffffff'

export type Rgb = [number, number, number]

export function parseHex(hex: string): Rgb {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!m) throw new Error(`Warna tidak valid: ${hex}`)
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const toHex = ([r, g, b]: Rgb) =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')

export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = parseHex(a)
  const [br, bg, bb] = parseHex(b)
  return toHex([ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t])
}

export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/** Warna teks (putih atau tinta gelap) dengan kontras terbaik di atas `bg`. */
export function pickOn(bg: string): string {
  return contrast(WHITE, bg) >= contrast(INK_DARK, bg) ? WHITE : INK_DARK
}

function adjustUntil(start: string, toward: string, ok: (c: string) => boolean): string {
  for (let t = 0; t <= 1.0001; t += 0.04) {
    const c = mix(start, toward, t)
    if (ok(c)) return c
  }
  return toward
}

const rgba = (hex: string, alpha: number) => {
  const [r, g, b] = parseHex(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export interface AccentPreset {
  id: string
  name: string
  /** Warna dasar mode terang (#rrggbb); null = Sage bawaan desain. */
  hex: string | null
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: 'sage', name: 'Sage', hex: null },
  { id: 'sand', name: 'Sand', hex: '#a68a5b' },
  { id: 'olive', name: 'Olive', hex: '#7f8744' },
  { id: 'clay', name: 'Clay', hex: '#b5694f' },
  { id: 'slate', name: 'Slate', hex: '#5f7a94' },
]

/** Warna swatch untuk ditampilkan di pemilih (Sage memakai nilai desain). */
export const presetSwatch = (p: AccentPreset) => p.hex ?? '#727c62'

/** Variabel CSS aksen untuk warna dasar dan mode tertentu. null = pakai token CSS bawaan. */
export function accentVars(hex: string | null, mode: 'light' | 'dark'): Record<string, string> | null {
  if (!hex) return null
  if (mode === 'light') {
    const primary = hex.toLowerCase()
    // Teks/tombol bertulisan memakai varian yang cukup gelap terhadap kanvas.
    const strong = adjustUntil(primary, '#000000', (c) => contrast(c, CANVAS_LIGHT) >= 4.5)
    return {
      '--accent-primary': primary,
      '--accent-strong': strong,
      '--accent-hover': mix(strong, '#000000', 0.12),
      '--accent-soft': rgba(primary, 0.12),
      '--on-accent': pickOn(primary),
      '--on-strong': pickOn(strong),
    }
  }
  const primary = mix(hex, WHITE, 0.38)
  const strong = adjustUntil(primary, WHITE, (c) => contrast(c, SURFACE_DARK) >= 4.5)
  return {
    '--accent-primary': primary,
    '--accent-strong': strong,
    '--accent-hover': mix(primary, WHITE, 0.15),
    '--accent-soft': rgba(primary, 0.16),
    '--on-accent': pickOn(primary),
    '--on-strong': pickOn(strong),
  }
}
