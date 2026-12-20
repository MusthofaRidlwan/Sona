import type { Track } from '../lib/db'
import { TrackCover } from './TrackCover'
import { IconHeart, IconNext, IconPause, IconPlay, formatTime } from './Icons'

export function MiniPlayer({
  track,
  playing,
  time,
  isFav,
  volume,
  onVolumeChange,
  onTogglePlay,
  onNext,
  onToggleFav,
  onOpen,
}: {
  track: Track
  playing: boolean
  time: { current: number; duration: number }
  isFav: boolean
  volume: number
  onVolumeChange: (v: number) => void
  onTogglePlay: () => void
  onNext: () => void
  onToggleFav: () => void
  onOpen: () => void
}) {
  const pct = time.duration > 0 ? Math.min(100, (time.current / time.duration) * 100) : 0
  return (
    <div className="mini-player" role="region" aria-label="Mini player">
      <div className="mini-progress" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
      <button type="button" className="mini-main" onClick={onOpen} aria-label={`Open Now Playing: ${track.title}`}>
        <div className="mini-cover">
          <TrackCover cover={track.cover} alt={track.title} small />
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div className="mini-title">{track.title}</div>
          <div className="mini-artist">
            {track.artist}
            <span className="tabular"> · {formatTime(time.current)}</span>
          </div>
        </div>
      </button>
      <div className="mini-actions">
        <button
          type="button"
          className={`icon-btn ${isFav ? 'accent' : 'muted'}`}
          onClick={onToggleFav}
          aria-label={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
        >
          <IconHeart size={20} filled={isFav} />
        </button>
        <button
          type="button"
          className="icon-btn"
          onClick={onTogglePlay}
          aria-label={playing ? 'Pause' : 'Play'}
        >
          {playing ? <IconPause size={22} /> : <IconPlay size={22} />}
        </button>
        <button type="button" className="icon-btn" onClick={onNext} aria-label="Next track">
          <IconNext size={20} />
        </button>
        <div className="mini-vol">
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            aria-label="Volume"
          />
        </div>
      </div>
    </div>
  )
}