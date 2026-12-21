import { usePlayer } from '../lib/store'
import { IconButton } from './primitives'

/** Kontrol pemutaran memakai aksi Playback Engine yang sudah ada. */
export function PlayerControls({ size = 'lg' }: { size?: 'lg' | 'sm' }) {
  const playing = usePlayer((s) => s.playing)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const hasTrack = usePlayer((s) => s.currentId != null)
  const { setPlaying, next, prev, toggleShuffle, cycleRepeat } = usePlayer.getState()

  const repeatLabel = repeat === 'off' ? 'Repeat: off' : repeat === 'all' ? 'Repeat: all' : 'Repeat: one'
  return (
    <div className={`controls controls--${size}`}>
      {size === 'lg' ? <IconButton icon="shuffle" label={shuffle ? 'Shuffle: on' : 'Shuffle: off'} pressed={shuffle} onClick={toggleShuffle} className={shuffle ? 'is-on' : ''} /> : null}
      <IconButton icon="prev" label="Previous" onClick={() => prev()} filled size={size === 'lg' ? 28 : 22} disabled={!hasTrack} />
      <button type="button" className="play-btn" aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)} disabled={!hasTrack}>
        <svg width={size === 'lg' ? 30 : 22} height={size === 'lg' ? 30 : 22} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          {playing ? (
            <>
              <rect x="6" y="4" width="4" height="16" rx="1" />
              <rect x="14" y="4" width="4" height="16" rx="1" />
            </>
          ) : (
            <path d="M7 4.5v15a.5.5 0 0 0 .77.42l12-7.5a.5.5 0 0 0 0-.84l-12-7.5A.5.5 0 0 0 7 4.5z" />
          )}
        </svg>
      </button>
      <IconButton icon="next" label="Next" onClick={() => next()} filled size={size === 'lg' ? 28 : 22} disabled={!hasTrack} />
      {size === 'lg' ? (
        <IconButton icon="repeat" label={repeatLabel} pressed={repeat !== 'off'} onClick={cycleRepeat} badge={repeat === 'one' ? '1' : undefined} className={repeat !== 'off' ? 'is-on' : ''} />
      ) : null}
    </div>
  )
}
