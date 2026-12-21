import type { ReactNode } from 'react'
import type { Track } from '../lib/db'
import { formatDuration } from '../lib/libraryView'
import { getAudioFormat } from '../lib/audioFormat'
import { Cover } from './Cover'
import { Icon } from './icons'

export function TrackRow({
  track,
  active,
  playing,
  showBadge,
  onPlay,
  onMenu,
  trailing,
}: {
  track: Track
  active: boolean
  playing: boolean
  showBadge: boolean
  onPlay: () => void
  onMenu: () => void
  trailing?: ReactNode
}) {
  const format = showBadge ? getAudioFormat(track.file) : null
  return (
    <div className={`track-row${active ? ' is-active' : ''}`} role="listitem">
      <button type="button" className="track-row__main" onClick={onPlay} aria-label={`Play ${track.title} by ${track.artist}`} aria-current={active ? 'true' : undefined}>
        <span className="track-row__cover">
          <Cover blob={track.cover} />
          {active ? (
            <span className={`wave${playing ? ' is-playing' : ''}`} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          ) : null}
        </span>
        <span className="track-row__text">
          <span className="track-row__title">{track.title}</span>
          <span className="track-row__sub">
            {format ? <span className="badge">{format}</span> : null}
            {track.artist} · {track.album}
          </span>
        </span>
        <span className="track-row__time tnum">{formatDuration(track.duration)}</span>
      </button>
      {trailing}
      <button type="button" className="icon-btn icon-btn--ghost track-row__menu" aria-label={`More actions for ${track.title}`} onClick={onMenu}>
        <Icon name="more" size={20} />
      </button>
    </div>
  )
}
