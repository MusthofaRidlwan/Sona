// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { resetIndexedDB, restartApp } from '../test/idb'

let s: typeof import('./settings')

beforeEach(async () => {
  resetIndexedDB()
  s = await import('./settings')
})

describe('Settings persistence', () => {
  it('database kosong menghasilkan nilai bawaan', async () => {
    expect(await s.loadSettings()).toEqual(s.DEFAULT_SETTINGS)
  })

  it('tema, warna aksen, dan preferensi playback tersimpan dan bertahan setelah aplikasi dimulai ulang', async () => {
    await s.saveSettings({ theme: 'dark', accentColor: '#FF8800', playback: { shuffle: true, repeat: 'all' } })

    restartApp()
    const again = await import('./settings')
    expect(await again.loadSettings()).toEqual({
      theme: 'dark',
      accentColor: '#ff8800', // dinormalkan ke huruf kecil
      playback: { shuffle: true, repeat: 'all' },
    })
    await again.useSettings.getState().load()
    expect(again.useSettings.getState()).toMatchObject({ loaded: true, settings: { theme: 'dark' } })
  })

  it('patch parsial hanya mengubah yang disebut dan menggabungkan playback', async () => {
    await s.saveSettings({ theme: 'light', playback: { shuffle: true } })
    const next = await s.saveSettings({ playback: { repeat: 'one' } })
    expect(next).toEqual({ theme: 'light', accentColor: null, playback: { shuffle: true, repeat: 'one' } })
    expect((await s.saveSettings({ accentColor: null })).theme).toBe('light')
  })

  it('nilai tidak valid ditolak saat menyimpan dan tidak menulis apa pun', async () => {
    await expect(s.saveSettings({ theme: 'neon' as never })).rejects.toThrow(/theme/i)
    await expect(s.saveSettings({ accentColor: 'merah' })).rejects.toThrow(/#rrggbb/)
    await expect(s.saveSettings({ playback: { repeat: 'x' as never } })).rejects.toThrow()
    expect(await s.loadSettings()).toEqual(s.DEFAULT_SETTINGS)
  })

  it('data tersimpan yang rusak dibaca sebagai nilai bawaan per bidang (tanpa crash)', async () => {
    const { getDb } = await import('./db')
    const db = await getDb()
    await db.put('settings', { key: 'theme', value: 'neon', updatedAt: 1 })
    await db.put('settings', { key: 'accentColor', value: 12345, updatedAt: 1 })
    await db.put('settings', { key: 'playback', value: { shuffle: 'ya', repeat: 'all' }, updatedAt: 1 })
    expect(await s.loadSettings()).toEqual({
      theme: 'system',
      accentColor: null,
      playback: { shuffle: false, repeat: 'all' },
    })
  })
})
