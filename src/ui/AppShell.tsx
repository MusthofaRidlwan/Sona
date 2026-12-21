import { useEffect, useRef } from 'react'
import { useRoute } from '../lib/router'
import { useUi } from '../lib/ui'
import { useLayout } from '../lib/useMediaQuery'
import { useCurrentTrack } from './hooks'
import { BottomNav, Sidebar } from './Navigation'
import { DockedPlayer, MiniPlayer } from './MiniPlayer'
import { NowPlayingHost } from './NowPlaying'
import { ModalHost } from './ModalHost'
import { ToastHost } from './Toast'
import { Banners } from './Banners'
import { useShortcuts } from './useShortcuts'
import { Home } from './screens/Home'
import { Library } from './screens/Library'
import { PlaylistDetail, Playlists } from './screens/Playlists'
import { Settings } from './screens/Settings'

export function AppShell() {
  const route = useRoute()
  const layout = useLayout()
  const track = useCurrentTrack()
  const main = useRef<HTMLElement>(null)
  const overlayOpen = useUi((s) => s.nowPlayingOpen)
  useShortcuts()

  // Pindah layar: kembali ke atas.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [route.name, route.name === 'playlist' ? route.id : ''])

  let screen
  switch (route.name) {
    case 'library':
      screen = <Library />
      break
    case 'playlists':
      screen = <Playlists />
      break
    case 'playlist':
      screen = <PlaylistDetail id={route.id} />
      break
    case 'settings':
      screen = <Settings />
      break
    default:
      screen = <Home />
  }

  return (
    <div className={`shell shell--${layout}${track ? ' has-player' : ''}`}>
      {/* Saat Now Playing terbuka, seluruh latar belakang inert: fokus dan pembaca layar tetap di dalam modal. */}
      <div inert={overlayOpen}>
        <button type="button" className="skip-link" onClick={() => main.current?.focus()}>
          Skip to content
        </button>
        {layout === 'desktop' ? <Sidebar route={route} /> : null}
        <main id="main" ref={main} tabIndex={-1} className="content">
          <Banners />
          {screen}
        </main>
        {track ? layout === 'desktop' ? <DockedPlayer track={track} /> : <MiniPlayer track={track} /> : null}
        {layout !== 'desktop' ? <BottomNav route={route} /> : null}
      </div>
      <NowPlayingHost />
      <ModalHost />
      <ToastHost />
    </div>
  )
}
