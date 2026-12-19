import { usePlayer } from '../lib/store'
import { formatTime } from '../lib/format'
import { Cover } from './Cover'
import type { useAudio } from '../lib/useAudio'

type AudioApi = ReturnType<typeof useAudio>

export function NowPlaying({ time, seek, current }: Pick<AudioApi, 'time' | 'seek' | 'current'>) {
  const playing = usePlayer((s) => s.playing)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const { setPlaying, next, prev, toggleShuffle, cycleRepeat } = usePlayer.getState()

  if (!current) return null

  return (
    <footer className="now">
      <div className="now-info">
        <Cover blob={current.cover} />
        <div className="row-text">
          <span className="row-title">{current.title}</span>
          <span className="row-sub">{current.artist}</span>
        </div>
      </div>

      <div className="now-seek">
        <span>{formatTime(time.current)}</span>
        <input
          type="range"
          min={0}
          max={time.duration || current.duration || 0}
          step={0.5}
          value={time.current}
          onChange={(e) => seek(Number(e.target.value))}
          aria-label="Posisi lagu"
        />
        <span>{formatTime(time.duration || current.duration)}</span>
      </div>

      <div className="now-controls">
        <button className={shuffle ? 'ctl on' : 'ctl'} onClick={toggleShuffle} aria-pressed={shuffle} aria-label="Acak">
          Acak
        </button>
        <button className="ctl" onClick={prev} aria-label="Lagu sebelumnya">
          Sebelumnya
        </button>
        <button className="ctl ctl-play" onClick={() => setPlaying(!playing)}>
          {playing ? 'Jeda' : 'Putar'}
        </button>
        <button className="ctl" onClick={() => next()} aria-label="Lagu berikutnya">
          Berikutnya
        </button>
        <button className={repeat === 'off' ? 'ctl' : 'ctl on'} onClick={cycleRepeat} aria-label="Ulangi">
          {repeat === 'off' ? 'Ulangi: mati' : repeat === 'all' ? 'Ulangi: semua' : 'Ulangi: satu'}
        </button>
      </div>
    </footer>
  )
}
