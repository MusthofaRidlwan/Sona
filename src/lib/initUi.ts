import { usePlayer } from './store'
import { useSettings } from './settings'
import { useFavorites } from './favoritesStore'
import { usePlaylists } from './playlistsStore'
import { usePlayStats } from './playStats'
import { useUi } from './ui'
import { applyTheme, systemPrefersDark } from './theme'
import { kvGet, kvSet } from './kv'
import { isSortKey } from './libraryView'

const PREFS_KEY = 'ui.prefs'
let started = false

/**
 * Menghubungkan UI ke fondasi yang sudah ada (sekali jalan):
 *  - tema dan aksen dari Settings diterapkan ke dokumen (dan mengikuti perubahan tema sistem);
 *  - favorit, playlist, riwayat putar, dan preferensi tampilan dimuat dari database;
 *  - favorit/playlist dimuat ulang saat library berubah (penghapusan lagu membersihkan referensinya di database);
 *  - lagu yang benar-benar mulai diputar dicatat untuk "Recently Played" dan "Most Played".
 */
export async function initUi() {
  if (started) return
  started = true

  const applyFromSettings = () => {
    const { settings, loaded } = useSettings.getState()
    if (loaded) applyTheme(settings.theme, settings.accentColor)
  }
  useSettings.subscribe(applyFromSettings)
  applyFromSettings()
  if (typeof window.matchMedia === 'function') {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      const { settings, loaded } = useSettings.getState()
      if (loaded && settings.theme === 'system') applyTheme('system', settings.accentColor, systemPrefersDark())
    })
  }

  await Promise.allSettled([
    useFavorites.getState().load(),
    usePlaylists.getState().load(),
    usePlayStats.getState().load(),
    (async () => {
      const prefs = await kvGet<{ audioBadge?: unknown; librarySort?: unknown }>(PREFS_KEY)
      if (!prefs) return
      useUi.setState({
        audioBadge: typeof prefs.audioBadge === 'boolean' ? prefs.audioBadge : false,
        librarySort: isSortKey(prefs.librarySort) ? prefs.librarySort : 'recent',
      })
    })(),
  ])

  useUi.subscribe((s, prev) => {
    if (s.audioBadge === prev.audioBadge && s.librarySort === prev.librarySort) return
    kvSet(PREFS_KEY, { audioBadge: s.audioBadge, librarySort: s.librarySort }).catch((e) => console.warn('Preferensi tampilan gagal disimpan.', e))
  })

  usePlayer.subscribe((s, prev) => {
    if (s.tracks !== prev.tracks) {
      void useFavorites.getState().load().catch(() => {})
      void usePlaylists.getState().load().catch(() => {})
    }
  })

  let lastRecorded: string | null = null
  const recordIfStarted = () => {
    const { playing, currentId } = usePlayer.getState()
    if (playing && currentId && currentId !== lastRecorded) {
      lastRecorded = currentId
      usePlayStats.getState().record(currentId)
    }
  }
  usePlayer.subscribe((s, prev) => {
    if (s.currentId !== prev.currentId || s.playing !== prev.playing) recordIfStarted()
  })
  recordIfStarted()
}
