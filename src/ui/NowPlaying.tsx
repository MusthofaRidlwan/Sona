import { useEffect, useRef } from 'react'
import { usePlayer } from '../lib/store'
import { useFavorites } from '../lib/favoritesStore'
import { useUi } from '../lib/ui'
import { toggleFavorite } from '../lib/actions'
import { useMediaQuery } from '../lib/useMediaQuery'
import type { Track } from '../lib/db'
import { Cover } from './Cover'
import { IconButton, Sheet } from './primitives'
import { Icon } from './icons'
import { PlayerControls } from './PlayerControls'
import { SeekBar } from './SeekBar'
import { QueuePanel } from './QueuePanel'
import { LyricsPanel } from './LyricsPanel'
import { useCurrentTrack, useSwipe } from './hooks'

function MiniControls() {
  return (
    <div className="lyrics-controls">
      <SeekBar thin showTimes={false} />
      <PlayerControls size="sm" />
    </div>
  )
}

export function NowPlayingHost() {
  const open = useUi((s) => s.nowPlayingOpen)
  const track = useCurrentTrack()
  // Tidak ada lagu aktif (mis. dihapus): tutup Now Playing, tidak ada yang bisa ditampilkan.
  useEffect(() => {
    if (open && !track) useUi.getState().closeNowPlaying()
  }, [open, track])
  if (!open || !track) return null
  return <NowPlaying track={track} />
}

function NowPlaying({ track }: { track: Track }) {
  const wide = useMediaQuery('(min-width: 768px)')
  const source = useUi((s) => s.source)
  const tab = useUi((s) => s.nowPlayingTab)
  const queueSheet = useUi((s) => s.queueSheetOpen)
  const lyricsOpen = useUi((s) => s.lyricsOpen)
  const playing = usePlayer((s) => s.playing)
  const isFavorite = useFavorites((s) => s.set.has(track.id))
  const closeRef = useRef<HTMLButtonElement>(null)
  const { next, prev } = usePlayer.getState()
  const { closeNowPlaying } = useUi.getState()
  const art = useSwipe({ onLeft: () => next(), onRight: () => prev() })
  const head = useSwipe({ onDown: closeNowPlaying })

  // Fokus ke tombol tutup saat dibuka, kembalikan ke pemicu saat ditutup.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    closeRef.current?.focus()
    return () => previous?.focus?.()
  }, [])

  const showTab = (t: 'queue' | 'lyrics') => {
    if (wide) useUi.getState().setNowPlayingTab(t)
    else if (t === 'queue') useUi.getState().setQueueSheet(true)
    else useUi.getState().setLyrics(true)
  }

  return (
    <div className="np" role="dialog" aria-modal="true" aria-label="Now playing" data-playing={playing}>
      <div className="np__layout">
        <div className="np__main">
          <header className="np__head" {...head.handlers}>
            <button ref={closeRef} type="button" className="icon-btn icon-btn--ghost" aria-label="Close now playing" onClick={closeNowPlaying}>
              <Icon name="down" size={26} />
            </button>
            <div className="np__source">
              <span>Playing from</span>
              <strong>{source ?? 'Library'}</strong>
            </div>
            <IconButton icon="more" label="More actions" onClick={() => useUi.getState().openDialog({ type: 'track-menu', trackId: track.id, context: 'now' })} />
          </header>

          <div className="np__art" {...art.handlers} style={{ touchAction: 'pan-y' }}>
            <Cover blob={track.cover} className="np__cover" label={`Artwork for ${track.title}`} />
          </div>

          <div className="np__meta">
            <div className="np__titles">
              <h1 className="np__title">{track.title}</h1>
              <p className="np__artist">
                {track.artist} · {track.album}
              </p>
            </div>
            <IconButton icon="heart" label={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'} filled={isFavorite} pressed={isFavorite} size={26} onClick={() => void toggleFavorite(track.id)} className={isFavorite ? 'is-fav' : ''} />
          </div>

          <SeekBar fallbackDuration={track.duration} />
          <PlayerControls />

          <div className="np__tabs">
            <button type="button" className="btn btn--secondary" aria-pressed={wide && tab === 'lyrics'} onClick={() => showTab('lyrics')}>
              <Icon name="lyrics" size={18} /> <span>Lyrics</span>
            </button>
            <button type="button" className="btn btn--secondary" aria-pressed={wide && tab === 'queue'} onClick={() => showTab('queue')}>
              <Icon name="queue" size={18} /> <span>Queue</span>
            </button>
          </div>
        </div>

        {wide ? (
          <aside className="np__side" aria-label={tab === 'queue' ? 'Queue' : 'Lyrics'}>
            <div className="np__side-body">{tab === 'queue' ? <QueuePanel onNavigateAway={closeNowPlaying} /> : <LyricsPanel track={track} />}</div>
          </aside>
        ) : null}
      </div>

      {!wide && queueSheet ? (
        <Sheet label="Queue" onClose={() => useUi.getState().setQueueSheet(false)} className="sheet--tall">
          <div className="sheet__bar">
            <span />
            <IconButton icon="x" label="Close queue" onClick={() => useUi.getState().setQueueSheet(false)} />
          </div>
          <QueuePanel onNavigateAway={closeNowPlaying} />
        </Sheet>
      ) : null}

      {!wide && lyricsOpen ? (
        <Sheet label="Lyrics" variant="full" onClose={() => useUi.getState().setLyrics(false)}>
          <header className="lyrics-head">
            <p>
              <strong>{track.title}</strong> · {track.artist}
            </p>
            <IconButton icon="x" label="Close lyrics" onClick={() => useUi.getState().setLyrics(false)} />
          </header>
          <LyricsPanel track={track} />
          <MiniControls />
        </Sheet>
      ) : null}
    </div>
  )
}
