import { EmptyState } from './primitives'
import type { Track } from '../lib/db'

/**
 * Halaman Lirik. Lirik belum tersedia di data layer (tidak ada parser .lrc maupun penyimpanan lirik),
 * jadi yang ditampilkan adalah empty state yang dirancang, tanpa tombol palsu.
 */
export function LyricsPanel({ track }: { track: Track }) {
  return (
    <div className="lyrics">
      <EmptyState
        icon="lyrics"
        title="No lyrics found for this track."
        body={`Lyrics for “${track.title}” aren’t available yet. Support for local .lrc and .txt files is planned for a future update.`}
      />
    </div>
  )
}
