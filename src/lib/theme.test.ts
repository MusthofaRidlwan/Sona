import { beforeEach, describe, expect, it } from 'vitest'
import { THEME_CACHE_KEY, applyTheme, resolveMode } from './theme'

const root = document.documentElement

beforeEach(() => {
  root.removeAttribute('data-theme')
  root.removeAttribute('style')
  localStorage.clear()
  document.head.innerHTML = '<meta name="theme-color" content="#F5F2EC">'
})

describe('applyTheme', () => {
  it('resolveMode: system mengikuti preferensi sistem, selain itu eksplisit', () => {
    expect(resolveMode('system', true)).toBe('dark')
    expect(resolveMode('system', false)).toBe('light')
    expect(resolveMode('light', true)).toBe('light')
    expect(resolveMode('dark', false)).toBe('dark')
  })

  it('tema eksplisit memasang data-theme; system menghapusnya (CSS mengikuti media query)', () => {
    applyTheme('dark', null, false)
    expect(root.getAttribute('data-theme')).toBe('dark')
    applyTheme('light', null, true)
    expect(root.getAttribute('data-theme')).toBe('light')
    applyTheme('system', null, true)
    expect(root.hasAttribute('data-theme')).toBe(false)
  })

  it('warna bilah browser mengikuti mode efektif', () => {
    const meta = () => document.querySelector('meta[name="theme-color"]')!.getAttribute('content')
    applyTheme('dark', null, false)
    expect(meta()).toBe('#191A18')
    applyTheme('system', null, false)
    expect(meta()).toBe('#F5F2EC')
    applyTheme('system', null, true)
    expect(meta()).toBe('#191A18')
  })

  it('aksen kustom menimpa variabel CSS sesuai mode dan dibersihkan saat kembali ke Sage', () => {
    applyTheme('light', '#b5694f', false)
    expect(root.style.getPropertyValue('--accent-primary')).toBe('#b5694f')
    const lightStrong = root.style.getPropertyValue('--accent-strong')
    applyTheme('dark', '#b5694f', false)
    expect(root.style.getPropertyValue('--accent-strong')).not.toBe(lightStrong)
    applyTheme('dark', null, false)
    expect(root.style.getPropertyValue('--accent-primary')).toBe('')
    expect(root.style.getPropertyValue('--accent-strong')).toBe('')
  })

  it('menulis cache untuk skrip pra-render di index.html', () => {
    applyTheme('dark', '#5f7a94', false)
    const cache = JSON.parse(localStorage.getItem(THEME_CACHE_KEY)!)
    expect(cache.theme).toBe('dark')
    expect(cache.light['--accent-primary']).toBe('#5f7a94')
    expect(cache.dark['--accent-strong']).toBeTruthy()
    applyTheme('system', null, false)
    expect(JSON.parse(localStorage.getItem(THEME_CACHE_KEY)!)).toEqual({ theme: 'system', light: null, dark: null })
  })
})
