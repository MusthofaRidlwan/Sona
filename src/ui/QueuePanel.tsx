import { usePlayer } from '../lib/store'
import { useQueue } from '../lib/queue'
import { useUi } from '../lib/ui'
import { clearUpcoming } from '../lib/actions'
import { formatDuration } from '../lib/libraryView'
import { navigate } from '../lib/router'
import { Button, EmptyState } from './primitives'
import { Cover } from './Cover'
import { Icon } from './icons'
import { useTrackMap } from './hooks'

/** Isi Queue: Now Playing + Next in Queue. Memakai useQueue (urutan antrean eksplisit) dan aksi Playback Engine. */
export function QueuePanel({ onNavigateAway }: { onNavigateAway?: () => void }) {
  const trackIds = useQueue((s) => s.trackIds)
  const index = useQueue((s) => s.index)
  const currentId = usePlayer((s) => s.currentId)
  const playing = usePlayer((s) => s.playing)
  const shuffle = usePlayer((s) => s.shuffle)
  const map = useTrackMap()

  const items = trackIds.map((id, position) => ({ id, position, track: map.get(id) })).filter((i) => i.track)
  const now = index != null ? items.find((i) => i.position === index) : undefined
  const upcoming = items.filter((i) => (index == null ? true : i.position > index))

  return (
    <div className="queue">
      <div className="queue__head">
        <div>
          <h2 className="queue__title">Up Next</h2>
          <p className="muted">
            {items.length} {items.length === 1 ? 'track' : 'tracks'}
          </p>
        </div>
        {items.length ? (
          <Button variant="secondary" onClick={clearUpcoming} disabled={!upcoming.length}>
            Clear
          </Button>
        ) : null}
      </div>

      {!items.length ? (
        <EmptyState
          icon="queue"
          title="Queue is empty."
          body="Pick a track from your library to keep the music flowing."
          action={
            <Button
              variant="secondary"
              onClick={() => {
                onNavigateAway?.()
                navigate({ name: 'library' })
              }}
            >
              Browse Library
            </Button>
          }
        />
      ) : (
        <>
          {now?.track ? (
            <section aria-labelledby="q-now">
              <h3 id="q-now" className="queue__section">
                Now Playing
              </h3>
              <div className="queue-row is-now">
                <span className="queue-row__cover">
                  <Cover blob={now.track.cover} />
                  <span className={`wave${playing && currentId === now.id ? ' is-playing' : ''}`} aria-hidden="true">
                    <i />
                    <i />
                    <i />
                  </span>
                </span>
                <span className="queue-row__text">
                  <span className="queue-row__title">{now.track.title}</span>
                  <span className="queue-row__sub">{now.track.artist}</span>
                </span>
                <span className="pill-label">Now Playing</span>
                <span className="queue-row__time tnum">{formatDuration(now.track.duration)}</span>
              </div>
            </section>
          ) : null}

          <section aria-labelledby="q-next">
            <h3 id="q-next" className="queue__section">
              Next in Queue
            </h3>
            {shuffle ? <p className="note">Shuffle is on, so the next track is picked at random from this queue.</p> : null}
            {upcoming.length ? (
              <ul className="queue__list">
                {upcoming.map(({ id, position, track }) => (
                  <li key={`${id}-${position}`} className="queue-row">
                    <button type="button" className="queue-row__main" onClick={() => usePlayer.getState().playQueueItem(position)} aria-label={`Play ${track!.title} now`}>
                      <span className="queue-row__cover">
                        <Cover blob={track!.cover} />
                      </span>
                      <span className="queue-row__text">
                        <span className="queue-row__title">{track!.title}</span>
                        <span className="queue-row__sub">{track!.artist}</span>
                      </span>
                      <span className="queue-row__time tnum">{formatDuration(track!.duration)}</span>
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn--ghost"
                      aria-label={`More actions for ${track!.title}`}
                      onClick={() => useUi.getState().openDialog({ type: 'track-menu', trackId: id, context: 'queue', queuePosition: position })}
                    >
                      <Icon name="more" size={20} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted queue__none">Nothing queued after this track.</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}
