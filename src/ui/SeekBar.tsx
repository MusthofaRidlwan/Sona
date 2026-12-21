import { useState } from 'react'
import { usePlaybackTime, seekTo } from '../lib/playbackTime'
import { formatDuration } from '../lib/libraryView'

/** Seek bar. Saat digeser, label waktu kiri ikut berubah real-time dan audio tidak dijeda; posisi diterapkan saat dilepas. */
export function SeekBar({ fallbackDuration = 0, showTimes = true, thin = false }: { fallbackDuration?: number; showTimes?: boolean; thin?: boolean }) {
  const current = usePlaybackTime((s) => s.current)
  const duration = usePlaybackTime((s) => s.duration) || fallbackDuration
  const [drag, setDrag] = useState<number | null>(null)
  const shown = drag ?? current
  const pct = duration > 0 ? Math.min(100, (shown / duration) * 100) : 0

  const commit = () => {
    if (drag != null) seekTo(drag)
    setDrag(null)
  }

  return (
    <div className={`seek${thin ? ' seek--thin' : ''}`}>
      <input
        type="range"
        min={0}
        max={duration || 1}
        step={0.25}
        value={Math.min(shown, duration || 1)}
        disabled={!duration}
        aria-label="Seek"
        aria-valuetext={`${formatDuration(shown)} of ${formatDuration(duration)}`}
        style={{ ['--seek-pct' as string]: `${pct}%` }}
        onChange={(e) => setDrag(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
      />
      {showTimes ? (
        <div className="seek__times tnum">
          <span>{formatDuration(shown)}</span>
          <span>{formatDuration(duration)}</span>
        </div>
      ) : null}
    </div>
  )
}
