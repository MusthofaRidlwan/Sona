import { usePlayer } from '../lib/store'
import { usePlaybackTime } from '../lib/playbackTime'
import { useFavorites } from '../lib/favoritesStore'
import { toggleFavorite } from '../lib/actions'
import { useUi } from '../lib/ui'
import type { Track } from '../lib/db'
import { Cover } from './Cover'
import { IconButton } from './primitives'
import { useSwipe } from './hooks'
import { useLayout } from '../lib/useMediaQuery'
import { PlayerControls } from './PlayerControls'
import { SeekBar } from './SeekBar'

/** Mini Player mengambang: tap membuka Now Playing, geser kiri/kanan = Next/Previous. */
export function MiniPlayer({ track }: { track: Track }) {
  const playing = usePlayer((s) => s.playing)
  const isFavorite = useFavorites((s) => s.set.has(track.id))
  const progress = usePlaybackTime((s) => (s.duration > 0 ? Math.min(100, (s.current / s.duration) * 100) : 0))
  const layout = useLayout()
  const { setPlaying, next, prev } = usePlayer.getState()
  const swipe = useSwipe({ onLeft: () => next(), onRight: () => prev() })

  return (
    <div className="mini" role="region" aria-label="Mini player">
      <div className="mini__progress" aria-hidden="true">
        <span style={{ width: `${progress}%` }} />
      </div>
      <button
        type="button"
        className="mini__open"
        aria-label={`Open now playing: ${track.title} by ${track.artist}`}
        onClick={() => {
          if (!swipe.wasGesture()) useUi.getState().openNowPlaying()
        }}
        {...swipe.handlers}
      >
        <Cover blob={track.cover} className="mini__cover" />
        <span className="mini__text">
          <span className="mini__title">{track.title}</span>
          <span className="mini__sub">{track.artist}</span>
        </span>
      </button>
      <div className="mini__actions">
        <IconButton className="mini__heart" icon="heart" label={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'} filled={isFavorite} pressed={isFavorite} onClick={() => void toggleFavorite(track.id)} />
        <IconButton icon={playing ? 'pause' : 'play'} filled label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)} />
        <IconButton icon="next" filled label="Next" onClick={() => next()} />
        {layout === 'tablet' ? <VolumeButton /> : null}
      </div>
    </div>
  )
}

function VolumeButton() {
  const muted = useUi((s) => s.muted)
  return <IconButton icon={muted ? 'mute' : 'volume'} label={muted ? 'Unmute' : 'Mute'} pressed={muted} onClick={() => useUi.setState({ muted: !muted })} />
}

/** Bar player tertambat di desktop (76px): info, kontrol + seek, volume, dan pintasan Queue/Lyrics. */
export function DockedPlayer({ track }: { track: Track }) {
  const isFavorite = useFavorites((s) => s.set.has(track.id))
  const volume = useUi((s) => s.volume)
  const muted = useUi((s) => s.muted)
  return (
    <div className="dock" role="region" aria-label="Player">
      <DockInfo track={track} isFavorite={isFavorite} />
      <div className="dock__center">
        <DockControls />
      </div>
      <div className="dock__right">
        <IconButton icon={muted || volume === 0 ? 'mute' : 'volume'} label={muted ? 'Unmute' : 'Mute'} pressed={muted} onClick={() => useUi.setState({ muted: !muted })} />
        <input
          type="range"
          className="dock__volume"
          min={0}
          max={1}
          step={0.02}
          value={muted ? 0 : volume}
          aria-label="Volume"
          onChange={(e) => useUi.setState({ volume: Number(e.target.value), muted: false })}
        />
        <IconButton icon="lyrics" label="Lyrics" onClick={() => useUi.getState().openNowPlaying('lyrics')} />
        <IconButton icon="queue" label="Queue" onClick={() => useUi.getState().openNowPlaying('queue')} />
      </div>
    </div>
  )
}

function DockControls() {
  return (
    <>
      <PlayerControls size="lg" />
      <SeekBar />
    </>
  )
}

function DockInfo({ track, isFavorite }: { track: Track; isFavorite: boolean }) {
  return (
    <div className="dock__info">
      <button type="button" className="mini__open" aria-label={`Open now playing: ${track.title}`} onClick={() => useUi.getState().openNowPlaying()}>
        <Cover blob={track.cover} className="mini__cover" />
        <span className="mini__text">
          <span className="mini__title">{track.title}</span>
          <span className="mini__sub">{track.artist}</span>
        </span>
      </button>
      <IconButton icon="heart" label={isFavorite ? 'Remove from Favorites' : 'Add to Favorites'} filled={isFavorite} pressed={isFavorite} onClick={() => void toggleFavorite(track.id)} />
    </div>
  )
}
