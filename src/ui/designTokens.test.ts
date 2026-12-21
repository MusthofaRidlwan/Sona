// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { contrast } from '../lib/accent'

// fs dimuat dinamis supaya tipe Node tidak masuk ke tsconfig aplikasi.
const fs = (await import(/* @vite-ignore */ 'node:' + 'fs')) as { readFileSync(path: URL, encoding: string): string }
const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8')

/** Ambil variabel `--nama: nilai;` dari satu blok selector. */
function tokens(selector: string): Record<string, string> {
  const start = css.indexOf(selector + ' {')
  expect(start, `blok ${selector} tidak ditemukan`).toBeGreaterThan(-1)
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('\n}', start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

const light = tokens(':root')
const dark = tokens(":root[data-theme='dark']")
const darkAuto = tokens('  :root:not([data-theme])')

describe('token desain mengikuti Final Design Handoff', () => {
  it('palet inti terang dan gelap persis seperti spesifikasi (kecuali --text-secondary terang)', () => {
    expect(light).toMatchObject({
      'bg-canvas': '#f5f2ec',
      'bg-surface': '#ffffff',
      'text-primary': '#292822',
      'border-subtle': '#e6e0d6',
      'accent-primary': '#727c62',
      'semantic-danger': '#9e473d',
    })
    expect(dark).toMatchObject({
      'bg-canvas': '#191a18',
      'bg-surface': '#252622',
      'bg-surface-elevated': '#2d2f2a',
      'text-primary': '#f2f0e9',
      'text-secondary': '#aaa99f',
      'border-subtle': '#393a34',
      'accent-primary': '#a8b394',
      'accent-hover': '#b8c3a4',
      'on-accent': '#191a18',
      'semantic-danger': '#e07a6e',
      'semantic-warning': '#d8b268',
    })
  })

  it('mode gelap otomatis (media query) identik dengan mode gelap eksplisit', () => {
    for (const k of Object.keys(dark)) {
      if (k === 'color-scheme') continue
      expect(darkAuto[k], k).toBe(dark[k])
    }
  })

  it('skala radius 6/10/14/18/24/pill dan grid spasi sesuai spesifikasi', () => {
    expect(light).toMatchObject({ 'r-xs': '6px', 'r-sm': '10px', 'r-md': '14px', 'r-lg': '18px', 'r-xl': '24px', 'r-pill': '9999px' })
    expect(light).toMatchObject({ 'nav-h': '64px', 'mini-h': '64px', 'dock-h': '76px' })
  })

  it('tipografi: Newsreader + Plus Jakarta Sans dari berkas lokal (offline)', () => {
    expect(light['font-serif']).toContain('Newsreader')
    expect(light['font-sans']).toContain('Plus Jakarta Sans')
    expect(css).toMatch(/url\('\.\/assets\/fonts\/newsreader-latin-wght-normal\.woff2'\)/)
    expect(css).not.toMatch(/fonts\.googleapis|fonts\.gstatic/) // tidak boleh bergantung pada jaringan
  })
})

describe('kontras WCAG AA', () => {
  const pairs = (t: Record<string, string>, name: string) => {
    const bgs = [t['bg-canvas'], t['bg-surface']]
    return [
      ...bgs.flatMap((bg) => [
        [`${name}: text-primary di ${bg}`, t['text-primary'], bg, 4.5],
        [`${name}: text-secondary di ${bg}`, t['text-secondary'], bg, 4.5],
        [`${name}: accent-strong (teks aktif) di ${bg}`, t['accent-strong'], bg, 4.5],
      ]),
      [`${name}: teks tombol primer`, t['on-strong'], t['accent-strong'], 4.5],
      [`${name}: ikon di atas isian aksen`, t['on-accent'], t['accent-primary'], 3],
      [`${name}: danger di surface`, t['semantic-danger'], t['bg-surface'], 4.5],
    ] as [string, string, string, number][]
  }
  for (const [label, fg, bg, min] of [...pairs(light, 'terang'), ...pairs(dark, 'gelap')]) {
    it(`${label} >= ${min}:1`, () => {
      expect(contrast(fg, bg)).toBeGreaterThanOrEqual(min)
    })
  }
})

describe('gerak dan aksesibilitas CSS', () => {
  it('menghormati prefers-reduced-motion dan menyediakan focus-visible', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)/)
    expect(css).toMatch(/transition-duration: 0\.01ms !important/)
    expect(css).toMatch(/:focus-visible/)
  })

  it('animasi dekoratif hanya di bawah prefers-reduced-motion: no-preference', () => {
    const outside = css.split(/@media \(prefers-reduced-motion: no-preference\)/)[0]
    expect(outside).not.toMatch(/animation:/)
  })

  it('target sentuh minimal 44px untuk tombol ikon dan tombol utama', () => {
    expect(css).toMatch(/\.icon-btn \{[^}]*width: 44px;[^}]*height: 44px;/s)
    expect(css).toMatch(/\.btn \{[^}]*min-height: 44px;/s)
  })

  it('safe area dipakai pada bottom nav, mini player, dan sheet', () => {
    expect(css).toMatch(/env\(safe-area-inset-bottom/)
    expect(css).toMatch(/env\(safe-area-inset-top/)
  })
})
