import { describe, expect, it } from 'vitest'
import { ACCENT_PRESETS, CANVAS_LIGHT, SURFACE_DARK, accentVars, contrast, mix, parseHex, pickOn, toHex } from './accent'

describe('matematika warna', () => {
  it('parse/format hex dan campuran warna', () => {
    expect(parseHex('#727C62')).toEqual([114, 124, 98])
    expect(toHex([114, 124, 98])).toBe('#727c62')
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(() => parseHex('merah')).toThrow()
  })

  it('kontras hitam-putih = 21:1 dan pickOn memilih teks yang terbaca', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(pickOn('#ffffff')).toBe('#191a18')
    expect(pickOn('#191a18')).toBe('#ffffff')
  })
})

describe('aksen kustom menjaga kontras teks >= 4.5:1', () => {
  for (const preset of ACCENT_PRESETS.filter((p) => p.hex)) {
    it(`${preset.name}: terang dan gelap`, () => {
      const light = accentVars(preset.hex, 'light')!
      expect(contrast(light['--accent-strong'], CANVAS_LIGHT)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(light['--accent-strong'], '#ffffff')).toBeGreaterThanOrEqual(4.5)
      expect(contrast(light['--on-strong'], light['--accent-strong'])).toBeGreaterThanOrEqual(4.5)
      expect(contrast(light['--on-accent'], light['--accent-primary'])).toBeGreaterThanOrEqual(3) // ikon di atas isian

      const dark = accentVars(preset.hex, 'dark')!
      expect(contrast(dark['--accent-strong'], SURFACE_DARK)).toBeGreaterThanOrEqual(4.5)
      expect(contrast(dark['--on-strong'], dark['--accent-strong'])).toBeGreaterThanOrEqual(4.5)
      expect(dark['--accent-soft']).toMatch(/^rgba\(\d+, \d+, \d+, 0\.16\)$/)
    })
  }

  it('Sage bawaan (null) tidak menimpa token CSS', () => {
    expect(accentVars(null, 'light')).toBeNull()
    expect(accentVars(null, 'dark')).toBeNull()
  })

  it('warna yang sudah gelap tidak digelapkan lagi tanpa perlu', () => {
    const v = accentVars('#304030', 'light')!
    expect(v['--accent-strong']).toBe('#304030')
  })
})
