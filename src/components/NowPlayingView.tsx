import type { Track } from '../lib/db'
import type { RepeatMode } from '../lib/store'
import { TrackCover } from './TrackCover'
import {
  IconChevronDown,
  IconHeart,
  IconLyrics,
  IconNext,
  IconPause,
  IconPlay,
  IconPrev,
  IconQueue,
  IconRepeat,
  IconShuffle,
  formatTime,
} from './Icons'

export function NowPlayingView({
  track,
  contextLabel,
  playing,
  shuffle,
  repeat,
  isFav,
  time,
  onSeek,
  onTogglePlay,
  onPrev,
  onNext,
  onToggleShuffle,
  onCycleRepeat,
  onToggleFav,
  onOpenQueue,
  onOpenLyrics,
  onClose,
}: {
  track: Track
  contextLabel: string
  playing: boolean
  shuffle: boolean
  repeat: RepeatMode
  isFav: boolean
  time: { current: number; duration: number }
  onSeek: (t: number) => void
  onTogglePlay: () => void
  onPrev: () => void
  onNext: () => void
  onToggleShuffle: () => void
  onCycleRepeat: () => void
  onToggleFav: () => void
  onOpenQueue: () => void
  onOpenLyrics: () => void
  onClose: () => void
}) {
  const dur = time.duration || track.duration || 0
  return (
    <div className="now-overlay" role="dialog" aria-modal="true" aria-label="Now Playing">
      <div className="now-header">
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Now Playing">
          <IconChevronDown />
        </button>
        <div className="now-context">
          Playing from
          <strong>{contextLabel}</strong>
        </div>
        <div style={{ width: 44 }} />
      </div>

      <div className="now-stage">
        <div className={`now-artwork ${playing ? '' : 'paused'}`}>
          <TrackCover cover={track.cover} alt={track.title} />
        </div>

        <div className="now-right">
          <div className="now-meta-row">
            <div style={{ minWidth: 0 }}>
              <h2 className="now-title">{track.title}</h2>
              <p className="now-artist">
                {track.artist} · {track.album}
              </p>
            </div>
            <button
              type="button"
              className={`icon-btn ${isFav ? 'accent' : 'muted'}`}
              onClick={onToggleFav}
              aria-label={isFav ? 'Remove from Favorites' : 'Add to Favorites'}
            >
              <IconHeart filled={isFav} />
            </button>
          </div>

          <div className="seek-wrap">
            <input
              type="range"
              min={0}
              max={dur || 1}
              step={0.1}
              value={Math.min(time.current, dur || 1)}
              onChange={(e) => onSeek(Number(e.target.value))}
              aria-label="Seek position"
            />
            <div className="seek-times tabular">
              <span>{formatTime(time.current)}</span>
              <span>{formatTime(dur)}</span>
            </div>
          </div>

          <div className="now-controls">
            <button
              type="button"
              className={`icon-btn ${shuffle ? 'accent' : 'muted'}`}
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Shuffle on' : 'Shuffle off'}
            >
              <IconShuffle />
            </button>
            <button type="button" className="icon-btn" onClick={onPrev} aria-label="Previous track">
              <IconPrev />
            </button>
            <button
              type="button"
              className="play-fab"
              onClick={onTogglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
            >
              {playing ? <IconPause size={28} /> : <IconPlay size={28} />}
            </button>
            <button type="button" className="icon-btn" onClick={onNext} aria-label="Next track">
              <IconNext />
            </button>
            <button
              type="button"
              className={`icon-btn ${repeat !== 'off' ? 'accent' : 'muted'}`}
              onClick={onCycleRepeat}
              aria-label={`Repeat: ${repeat}`}
            >
              <IconRepeat one={repeat === 'one'} />
            </button>
          </div>

          <div className="now-bottom-bar">
            <button type="button" className="btn-pill" onClick={onOpenLyrics}>
              <IconLyrics size={18} />
              Lyrics
            </button>
            <button type="button" className="btn-pill" onClick={onOpenQueue}>
              <IconQueue size={18} />
              Queue
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}