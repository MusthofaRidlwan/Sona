import type { Track } from '../lib/db'
import { TrackCover } from './TrackCover'
import { IconClose, IconWave, formatTime } from './Icons'

export function QueueSheet({
  trackIds,
  currentIndex,
  tracksById,
  onPlayIndex,
  onRemoveAt,
  onMove,
  onClear,
  onClose,
}: {
  trackIds: readonly string[]
  currentIndex: number | null
  tracksById: Map<string, Track>
  onPlayIndex: (idx: number) => void
  onRemoveAt: (idx: number) => void
  onMove: (from: number, to: number) => void
  onClear: () => void
  onClose: () => void
}) {
  const currentId = currentIndex != null ? trackIds[currentIndex] : undefined
  const currentTrack = currentId ? tracksById.get(currentId) : undefined

  return (
    <div className="overlay-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Up Next">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="sheet-header">
          <div>
            <h2>Up Next</h2>
            <p className="sona-subtitle">{trackIds.length} tracks</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            {trackIds.length > 0 && (
              <button type="button" className="btn-pill compact" onClick={onClear}>
                Clear
              </button>
            )}
            <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Queue">
              <IconClose />
            </button>
          </div>
        </div>

        <div className="sheet-body">
          {trackIds.length === 0 ? (
            <div className="empty-state">
              <h3>Queue is empty.</h3>
              <p>Pick a track from your library to keep the music flowing.</p>
            </div>
          ) : (
            <>
              {currentTrack && (
                <div style={{ marginBottom: 16 }}>
                  <p className="sona-subtitle" style={{ marginBottom: 8, fontWeight: 600 }}>Now Playing</p>
                  <div className="track-row active">
                    <div className="track-row-main">
                      <div className="track-thumb">
                        <TrackCover cover={currentTrack.cover} alt={currentTrack.title} small />
                        <div className="track-wave"><IconWave size={16} /></div>
                      </div>
                      <div className="track-meta">
                        <div className="track-title">{currentTrack.title}</div>
                        <div className="track-sub">{currentTrack.artist}</div>
                      </div>
                      <span className="track-duration tabular">{formatTime(currentTrack.duration)}</span>
                    </div>
                  </div>
                </div>
              )}

              <p className="sona-subtitle" style={{ marginBottom: 8, fontWeight: 600 }}>Next in Queue</p>
              <ul className="track-list">
                {trackIds.map((id, idx) => {
                  if (idx === currentIndex) return null
                  const t = tracksById.get(id)
                  if (!t) return null
                  return (
                    <li key={`${id}-${idx}`} className="track-row">
                      <button type="button" className="track-row-main" onClick={() => onPlayIndex(idx)}>
                        <div className="track-thumb">
                          <TrackCover cover={t.cover} alt={t.title} small />
                        </div>
                        <div className="track-meta">
                          <div className="track-title">{t.title}</div>
                          <div className="track-sub">{t.artist}</div>
                        </div>
                      </button>
                      <button
                        type="button"
                        className="icon-btn muted"
                        onClick={() => onMove(idx, Math.max(0, idx - 1))}
                        disabled={idx === 0}
                        aria-label={`Move ${t.title} up`}
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        className="icon-btn muted"
                        onClick={() => onRemoveAt(idx)}
                        aria-label={`Remove ${t.title} from queue`}
                      >
                        <IconClose size={16} />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  )
}