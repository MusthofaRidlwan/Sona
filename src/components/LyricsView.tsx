import type { Track } from '../lib/db'
import { IconClose } from './Icons'

export function LyricsView({ track, onClose }: { track: Track; onClose: () => void }) {
  return (
    <div className="overlay-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Lyrics">
      <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grab" />
        <div className="sheet-header">
          <div style={{ minWidth: 0 }}>
            <h2 style={{ fontSize: 18, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {track.title}
            </h2>
            <p className="sona-subtitle">{track.artist}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close Lyrics">
            <IconClose />
          </button>
        </div>
        <div className="sheet-body">
          <div className="empty-state">
            <h3>No lyrics found for this track.</h3>
            <p>
              Synced lyrics (.lrc parser) and manual lyrics import are not available in this build yet.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}