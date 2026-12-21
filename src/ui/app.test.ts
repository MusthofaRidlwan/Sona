import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// Blob/File bawaan Node agar bisa disimpan oleh fake-indexeddb (structuredClone Node tidak menerima Blob jsdom).
vi.hoisted(async () => {
  const nodeBuffer = (await import(/* @vite-ignore */ 'node:' + 'buffer')) as { Blob: typeof Blob; File: typeof File }
  Object.assign(globalThis, { Blob: nodeBuffer.Blob, File: nodeBuffer.File })
})

import 'fake-indexeddb/auto'
import { createAudioHarness } from '../test/audioHarness'
import { getDb, putTrack, type Track } from '../lib/db'
import { usePlayer } from '../lib/store'
import { useQueue } from '../lib/queue'
import { useFavorites } from '../lib/favoritesStore'
import { usePlaylists } from '../lib/playlistsStore'
import { usePlayStats } from '../lib/playStats'
import { useSettings, DEFAULT_SETTINGS } from '../lib/settings'
import { useUi } from '../lib/ui'
import { initUi } from '../lib/initUi'
import { getFavoriteIds } from '../lib/favorites'
import { loadSettings } from '../lib/settings'
import { AppShell } from './AppShell'
import { AudioEngine } from './AudioEngine'

const harness = createAudioHarness()
let root: Root
let container: HTMLElement
let width = 390

const ITEMS: [string, string, string, number, string][] = [
  ['Better Days', 'Sona', 'Morning Walk', 225, 'mp3'],
  ['Dreamscape', 'Sona', 'Blue Hour', 252, 'flac'],
  ['On Repeat', 'Sona', 'Blue Hour', 208, 'mp3'],
  ['Lost in Time', 'Kira', 'Dusk', 260, 'm4a'],
  ['The Journey', 'Kira', 'Dusk', 236, 'mp3'],
]

async function seedLibrary(count = ITEMS.length) {
  for (let i = 0; i < count; i++) {
    const [title, artist, album, duration, ext] = ITEMS[i]
    const track: Track = {
      id: `t${i}`,
      title,
      artist,
      album,
      duration,
      addedAt: 1000 - i,
      file: new File([`audio-${i}`], `${title}.${ext}`, { type: ext === 'flac' ? 'audio/flac' : 'audio/mpeg' }),
    }
    await putTrack(track)
  }
  await Promise.all([usePlayer.getState().load(), useFavorites.getState().load(), usePlaylists.getState().load()])
}

const q = (sel: string) => container.querySelector<HTMLElement>(sel)
const qa = (sel: string) => Array.from(container.querySelectorAll<HTMLElement>(sel))
/** Elemen berlabel; yang berada di latar belakang inert diabaikan (seperti pengguna sungguhan). */
const byLabel = (label: string) => qa(`[aria-label="${label}"]`).find((el) => !el.closest('[inert]')) ?? null
const byText = (selector: string, text: string | RegExp) =>
  qa(selector).filter((el) => !el.closest('[inert]')).find((el) => (typeof text === 'string' ? el.textContent?.trim() === text : text.test(el.textContent ?? '')))
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })
const click = async (el: HTMLElement | null | undefined) => {
  if (!el) throw new Error('Elemen tidak ditemukan')
  await act(async () => el.click())
  await flush()
}
const type = async (el: HTMLInputElement | HTMLTextAreaElement | null, value: string) => {
  if (!el) throw new Error('Input tidak ditemukan')
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, 'value')!.set!.call(el, value)
    el.dispatchEvent(new Event('input', { bubbles: true }))
  })
}
const go = async (hash: string) => {
  await act(async () => {
    window.location.hash = hash
    await new Promise((r) => setTimeout(r, 0))
  })
}
const titles = () => qa('.track-row__title').map((e) => e.textContent)

async function render() {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  await act(async () => root.render(createElement('div', null, createElement(AudioEngine), createElement(AppShell))))
  await flush()
}

beforeEach(async () => {
  harness.install()
  window.scrollTo = (() => {}) as typeof window.scrollTo
  window.matchMedia = ((query: string) => {
    const min = /min-width:\s*(\d+)px/.exec(query)
    return { matches: min ? width >= Number(min[1]) : false, media: query, addEventListener() {}, removeEventListener() {} }
  }) as unknown as typeof window.matchMedia
  width = 390
  window.location.hash = ''

  const db = await getDb()
  for (const store of ['tracks', 'favorites', 'playlists', 'settings', 'queue'] as const) await db.clear(store)
  usePlayer.setState({ tracks: [], currentId: null, playing: false, shuffle: false, repeat: 'off', importing: null, notice: null, failedIds: [], history: [], cycle: [], restartCount: 0 })
  useQueue.setState({ trackIds: [], index: null, loaded: false, persistError: null })
  useFavorites.setState({ ids: [], set: new Set(), loaded: false })
  usePlaylists.setState({ playlists: [], loaded: false })
  usePlayStats.setState({ stats: { recent: [], counts: {} }, loaded: false })
  useSettings.setState({ settings: DEFAULT_SETTINGS, loaded: false })
  useUi.setState({ nowPlayingOpen: false, queueSheetOpen: false, lyricsOpen: false, source: null, libraryFilter: 'all', librarySearch: '', librarySort: 'recent', libraryGroup: null, dialog: null, toast: null, audioBadge: true, volume: 1, muted: false })
  document.documentElement.removeAttribute('data-theme')
  document.documentElement.removeAttribute('style')
})

afterEach(async () => {
  await act(async () => root?.unmount())
  container?.remove()
  await harness.unmount()
})

describe('navigasi dan layar utama', () => {
  it('Home saat library kosong menampilkan empty state dengan aksi impor', async () => {
    await render()
    expect(container.textContent).toContain('Your story starts with a song.')
    expect(byText('button', 'Import Music')).toBeTruthy()
  })

  it('Home menampilkan sapaan, ringkasan offline, dan Recently Added (maks. 5)', async () => {
    await seedLibrary()
    await render()
    expect(q('.display')?.textContent).toMatch(/Good (morning|afternoon|evening)/)
    expect(container.textContent).toContain('5 tracks offline')
    expect(container.textContent).toContain('Recently Added')
    expect(titles()).toEqual(['Better Days', 'Dreamscape', 'On Repeat', 'Lost in Time', 'The Journey'])
  })

  it('bottom navigation berpindah antar layar dan menandai tab aktif', async () => {
    await seedLibrary()
    await render()
    const nav = (name: string) => byText('.bottom-nav a', name)!
    await click(nav('Library'))
    expect(q('.page-title')?.textContent).toBe('Library')
    expect(nav('Library').getAttribute('aria-current')).toBe('page')
    await click(nav('Playlists'))
    expect(q('.page-title')?.textContent).toBe('Playlists')
    await click(nav('Settings'))
    expect(q('.page-title')?.textContent).toBe('Settings')
    expect(nav('Home').hasAttribute('aria-current')).toBe(false)
  })

  it('layout mengikuti lebar: mobile=bottom nav, desktop=sidebar tanpa bottom nav', async () => {
    await render()
    expect(q('.bottom-nav')).toBeTruthy()
    expect(q('.sidebar')).toBeNull()
    await act(async () => root.unmount())
    container.remove()
    width = 1440
    await render()
    expect(q('.sidebar')).toBeTruthy()
    expect(q('.bottom-nav')).toBeNull()
    expect(q('.shell')?.className).toContain('shell--desktop')
  })
})

describe('Library', () => {
  it('pencarian menyaring daftar; tanpa hasil tampil empty state dan Clear Search memulihkan', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    expect(titles()).toHaveLength(5)
    await type(q('.search input') as HTMLInputElement, 'blue hour')
    expect(titles()).toEqual(['Dreamscape', 'On Repeat'])
    await type(q('.search input') as HTMLInputElement, 'zzz')
    expect(container.textContent).toContain('No tracks match “zzz”.')
    await click(byText('button', 'Clear Search'))
    expect(titles()).toHaveLength(5)
  })

  it('filter Favorites memakai data Favorites; chip FLAC hanya ada bila ada lagu FLAC', async () => {
    await seedLibrary()
    await useFavorites.getState().toggle('t2')
    await go('#/library')
    await render()
    expect(byText('.chip', 'FLAC')).toBeTruthy()
    await click(byText('.chip', 'Favorites'))
    expect(titles()).toEqual(['On Repeat'])
    await click(byText('.chip', 'FLAC'))
    expect(titles()).toEqual(['Dreamscape'])
  })

  it('tanpa lagu FLAC, chip FLAC disembunyikan', async () => {
    await seedLibrary(1)
    await go('#/library')
    await render()
    expect(byText('.chip', 'FLAC')).toBeUndefined()
  })

  it('Sort mengubah urutan dan tersimpan di state UI', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(q('.chip--sort'))
    await click(byText('[role="menuitemradio"]', 'Title A–Z'))
    expect(titles()).toEqual(['Better Days', 'Dreamscape', 'Lost in Time', 'On Repeat', 'The Journey'])
    expect(useUi.getState().librarySort).toBe('title')
  })

  it('filter Albums menampilkan grup; membuka album menyaring lagunya dan bisa kembali', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(byText('.chip', 'Albums'))
    expect(qa('.card--grid')).toHaveLength(3)
    await click(byLabel('Blue Hour, 2 songs'))
    expect(titles()).toEqual(['Dreamscape', 'On Repeat'])
    await click(byLabel('Back to albums'))
    expect(qa('.card--grid')).toHaveLength(3)
  })
})

describe('pemutaran dari UI memakai Playback Engine', () => {
  it('mengetuk lagu memutar dan memakai daftar yang tampil sebagai antrean; Mini Player muncul', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await type(q('.search input') as HTMLInputElement, 'sona')
    await click(byLabel('Play Dreamscape by Sona'))
    expect(usePlayer.getState().currentId).toBe('t1')
    expect(usePlayer.getState().playing).toBe(true)
    expect(useQueue.getState().trackIds).toEqual(['t0', 't1', 't2']) // hanya hasil pencarian, urutan tampil
    expect(q('.mini')?.textContent).toContain('Dreamscape')
    expect(useUi.getState().source).toBe('Search results')
  })

  it('Now Playing: judul, sumber, Next mengikuti antrean, Shuffle & Repeat terhubung ke state', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(byLabel('Play Better Days by Sona'))
    await click(q('.mini__open'))
    expect(q('.np__title')?.textContent).toBe('Better Days')
    expect(q('.np__source strong')?.textContent).toBe('Library')

    await click(byLabel('Next'))
    expect(q('.np__title')?.textContent).toBe('Dreamscape')

    await click(byLabel('Shuffle: off'))
    expect(usePlayer.getState().shuffle).toBe(true)
    expect(byLabel('Shuffle: on')?.getAttribute('aria-pressed')).toBe('true')
    await click(byLabel('Repeat: off'))
    expect(usePlayer.getState().repeat).toBe('all')
    await click(byLabel('Repeat: all'))
    expect(byLabel('Repeat: one')).toBeTruthy()
  })

  it('tombol hati terhubung ke data Favorites (tersimpan di database)', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(byLabel('Play Better Days by Sona'))
    await click(q('.mini__open'))
    await click(q('.np__meta button[aria-label="Add to Favorites"]'))
    await vi.waitFor(async () => expect(await getFavoriteIds()).toEqual(['t0']))
    expect(q('.np__meta button')?.getAttribute('aria-pressed')).toBe('true')
    await click(q('.np__meta button[aria-label="Remove from Favorites"]'))
    await vi.waitFor(async () => expect(await getFavoriteIds()).toEqual([]))
  })

  it('Queue sheet: Now Playing + Next in Queue, hapus item, dan Clear menyisakan lagu aktif', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(byLabel('Play Better Days by Sona'))
    await click(q('.mini__open'))
    await click(byText('.np__tabs button', 'Queue'))
    expect(container.textContent).toContain('Up Next')
    expect(container.textContent).toContain('5 tracks')
    expect(qa('.queue__list .queue-row')).toHaveLength(4)

    await click(byLabel('More actions for Dreamscape'))
    await click(byText('[role="menuitem"]', 'Remove from queue'))
    expect(useQueue.getState().trackIds).toEqual(['t0', 't2', 't3', 't4'])
    expect(qa('.queue__list .queue-row')).toHaveLength(3)

    await click(byLabel('More actions for The Journey'))
    await click(byText('[role="menuitem"]', 'Move up'))
    expect(useQueue.getState().trackIds).toEqual(['t0', 't2', 't4', 't3'])

    await click(byText('button', 'Clear'))
    expect(useQueue.getState().trackIds).toEqual(['t0'])
    expect(usePlayer.getState().currentId).toBe('t0') // lagu aktif tidak berhenti
    expect(container.textContent).toContain('Nothing queued after this track.')
  })

  it('Queue kosong menampilkan empty state', async () => {
    await seedLibrary()
    await render()
    useUi.setState({ nowPlayingOpen: true })
    usePlayer.setState({ currentId: 't0' })
    await flush()
    await click(byText('.np__tabs button', 'Queue'))
    expect(container.textContent).toContain('Queue is empty.')
  })

  it('Lyrics: halaman dengan empty state, tanpa tombol palsu', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(byLabel('Play Better Days by Sona'))
    await click(q('.mini__open'))
    await click(byText('.np__tabs button', 'Lyrics'))
    expect(container.textContent).toContain('No lyrics found for this track.')
    expect(byText('button', /Add Lyrics/i)).toBeUndefined()
    await click(byLabel('Close lyrics'))
    expect(container.textContent).not.toContain('No lyrics found')
  })

  it('pintasan keyboard: Space jeda/putar, Esc menutup Now Playing', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(byLabel('Play Better Days by Sona'))
    await click(q('.mini__open'))
    const press = (key: string) => act(async () => void document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
    await press(' ')
    expect(usePlayer.getState().playing).toBe(false)
    await press(' ')
    expect(usePlayer.getState().playing).toBe(true)
    await press('Escape')
    expect(useUi.getState().nowPlayingOpen).toBe(false)
  })
})

describe('menu lagu dan Playlists', () => {
  it('buat playlist, tambah lagu dari menu, putar, dan hapus playlist tanpa menghapus lagu', async () => {
    await seedLibrary()
    await go('#/playlists')
    await render()
    expect(container.textContent).toContain('Curate your own chapters.')

    await click(byText('button', 'New Playlist'))
    await type(q('.field input') as HTMLInputElement, 'Santai')
    await click(byText('button', 'Create playlist'))
    await vi.waitFor(() => expect(usePlaylists.getState().playlists.map((p) => p.name)).toEqual(['Santai']))
    expect(window.location.hash).toMatch(/^#\/playlists\/.+/) // langsung membuka detail playlist baru
    expect(container.textContent).toContain('This playlist is empty.')

    await go('#/library')
    await click(byLabel('More actions for Dreamscape'))
    await click(byText('[role="menuitem"]', 'Add to Playlist'))
    await click(byText('[role="menuitem"]', /Santai/))
    await vi.waitFor(() => expect(usePlaylists.getState().playlists[0].trackIds).toEqual(['t1']))

    await go(`#/playlists/${usePlaylists.getState().playlists[0].id}`)
    expect(titles()).toEqual(['Dreamscape'])
    await click(byText('button', 'Play All'))
    expect(usePlayer.getState().currentId).toBe('t1')
    expect(useUi.getState().source).toBe('Santai')

    await click(byLabel('Delete playlist'))
    await click(byText('button', 'Delete playlist'))
    await vi.waitFor(() => expect(usePlaylists.getState().playlists).toEqual([]))
    expect(await (await getDb()).count('tracks')).toBe(5)
  })

  it('nama playlist kosong ditolak dengan pesan', async () => {
    await go('#/playlists')
    await render()
    await click(byText('button', 'New Playlist'))
    await click(byText('button', 'Create playlist'))
    expect(q('[role="alert"]')?.textContent).toContain('Give your playlist a name.')
    expect(usePlaylists.getState().playlists).toEqual([])
  })

  it('Remove from Library meminta konfirmasi, lalu menghapus lagu dan referensinya', async () => {
    await seedLibrary()
    await useFavorites.getState().toggle('t0')
    await go('#/library')
    await render()
    await click(byLabel('More actions for Better Days'))
    await click(byText('[role="menuitem"]', 'Remove from Library'))
    expect(container.textContent).toContain('Remove from library?')
    await click(byText('button', 'Cancel'))
    expect(titles()).toHaveLength(5)

    await click(byLabel('More actions for Better Days'))
    await click(byText('[role="menuitem"]', 'Remove from Library'))
    await click(byText('.btn--primary', 'Remove'))
    await vi.waitFor(() => expect(titles()).toHaveLength(4))
    expect(await getFavoriteIds()).toEqual([])
  })

  it('Track Info menampilkan detail termasuk format dan nama file', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    await click(byLabel('More actions for Dreamscape'))
    await click(byText('[role="menuitem"]', 'View Track Info'))
    expect(container.textContent).toContain('FLAC')
    expect(container.textContent).toContain('Size')
    expect(container.textContent).toContain('Blue Hour')
  })
})

describe('Settings, tema, dan batas fitur', () => {
  it('tema tersimpan ke Settings, diterapkan ke dokumen, dan pilihan aksen berfungsi', async () => {
    await initUi()
    useSettings.setState({ loaded: true }) // seperti setelah initPersistence memuat Settings
    await go('#/settings')
    await render()
    await click(byText('[role="radio"]', 'Dark'))
    await vi.waitFor(async () => expect((await loadSettings()).theme).toBe('dark'))
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark')

    await click(byLabel('Clay'))
    await vi.waitFor(async () => expect((await loadSettings()).accentColor).toBe('#b5694f'))
    expect(document.documentElement.style.getPropertyValue('--accent-primary')).not.toBe('')
    await click(byLabel('Sage'))
    await vi.waitFor(async () => expect((await loadSettings()).accentColor).toBeNull())
    expect(document.documentElement.style.getPropertyValue('--accent-primary')).toBe('')
  })

  it('Shuffle dan Repeat di Settings terhubung ke state playback', async () => {
    await go('#/settings')
    await render()
    await click(q('[role="switch"][aria-checked="false"]'))
    expect(usePlayer.getState().shuffle).toBe(true)
    await click(byText('[role="radio"]', 'One'))
    expect(usePlayer.getState().repeat).toBe('one')
    await click(byText('[role="radio"]', 'Off'))
    expect(usePlayer.getState().repeat).toBe('off')
  })

  it('fitur yang belum ada dinonaktifkan dan diberi keterangan; tidak ada Scan Missing / Clear Artwork Cache palsu', async () => {
    await go('#/settings')
    await render()
    const gapless = qa('[role="switch"]').find((s) => s.closest('.setting-row')?.textContent?.includes('Gapless'))!
    expect(gapless.hasAttribute('disabled')).toBe(true)
    expect(container.textContent).toContain('Not available yet.')
    expect(container.textContent).not.toMatch(/Scan Missing Files|Clear Artwork Cache/)
  })

  it('toggle Audio Format Badge menyembunyikan/menampilkan badge di daftar', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    expect(qa('.track-row .badge')).toHaveLength(5)
    await go('#/settings')
    await click(qa('[role="switch"]').find((s) => s.closest('.setting-row')?.textContent?.includes('Audio Format Badge'))!)
    await go('#/library')
    expect(qa('.track-row .badge')).toHaveLength(0)
  })
})

describe('aksesibilitas', () => {
  it('semua tombol dan tautan di setiap layar punya nama yang dapat dibaca; tidak ada banner offline', async () => {
    await seedLibrary()
    await useFavorites.getState().toggle('t0')
    await usePlaylists.getState().create('Daftar', '', ['t0'])
    await render()
    await click(byLabel('Play Better Days by Sona'))
    for (const hash of ['#/', '#/library', '#/playlists', '#/settings']) {
      await go(hash)
      const unnamed = qa('button, a[href], [role="switch"], [role="radio"], input').filter((el) => {
        if (el.hasAttribute('hidden') || el.getAttribute('aria-hidden') === 'true') return false
        const name = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || (el.textContent ?? '').trim() || el.getAttribute('placeholder')
        const labelled = (el as HTMLInputElement).labels?.length
        return !name && !labelled
      })
      expect(unnamed.map((e) => e.outerHTML.slice(0, 80)), hash).toEqual([])
    }
    expect(container.textContent).not.toMatch(/offline mode|no internet|no connection/i)
  })

  it('dialog modal: fokus masuk ke dalam, Esc menutup dan fokus kembali ke pemicu', async () => {
    await seedLibrary()
    await go('#/library')
    await render()
    const trigger = byLabel('More actions for Better Days')!
    trigger.focus()
    await click(trigger)
    expect(q('[role="dialog"]')?.contains(document.activeElement)).toBe(true)
    await act(async () => void q('[role="dialog"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
    expect(q('[role="dialog"]')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })
})
