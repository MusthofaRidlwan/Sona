import { usePlayer } from '../../lib/store'
import { useFavorites } from '../../lib/favoritesStore'
import { usePlayStats } from '../../lib/playStats'
import { formatTotalDuration, sortTracks, totalDuration, tracksByIds } from '../../lib/libraryView'
import { navigate } from '../../lib/router'
import { playFrom, useUi } from '../../lib/ui'
import { Cover } from '../Cover'
import { EmptyState, IconButton } from '../primitives'
import { ImportButton } from '../ImportButton'
import { TrackRow } from '../TrackRow'
import { Icon } from '../icons'
import { useTrackMap } from '../hooks'
import type { Track } from '../../lib/db'

export function greeting(hour: number) {
  if (hour < 5) return 'Good evening'
  if (hour < 12) return 'Good morning'
  if (hour < 18) return 'Good afternoon'
  return 'Good evening'
}

function TrackCard({ track, onPlay, size }: { track: Track; onPlay: () => void; size: 'lg' | 'md' }) {
  return (
    <button type="button" className={`card card--${size}`} onClick={onPlay} aria-label={`Play ${track.title} by ${track.artist}`}>
      <Cover blob={track.cover} className="card__art" />
      <span className="card__title">{track.title}</span>
      <span className="card__sub">{track.artist}</span>
    </button>
  )
}

export function Home() {
  const tracks = usePlayer((s) => s.tracks)
  const currentId = usePlayer((s) => s.currentId)
  const playing = usePlayer((s) => s.playing)
  const favoriteIds = useFavorites((s) => s.ids)
  const recentIds = usePlayStats((s) => s.stats.recent)
  const audioBadge = useUi((s) => s.audioBadge)
  const map = useTrackMap()

  const recent = tracksByIds(recentIds, map).slice(0, 12)
  const favorites = tracksByIds(favoriteIds, map).slice(0, 12)
  const added = sortTracks(tracks, 'recent').slice(0, 5)
  const total = totalDuration(tracks)

  const open = (kind: 'search' | 'settings') => {
    if (kind === 'settings') return navigate({ name: 'settings' })
    useUi.setState({ focusSearch: true })
    navigate({ name: 'library' })
  }

  const header = (
    <header className="app-bar">
      <span className="brand-word">Sona</span>
      <div className="app-bar__actions">
        <IconButton icon="search" label="Search your library" onClick={() => open('search')} />
        <IconButton icon="settings" label="Settings" onClick={() => open('settings')} />
      </div>
    </header>
  )

  if (!tracks.length) {
    return (
      <section>
        {header}
        <h1 className="display">{greeting(new Date().getHours())}</h1>
        <EmptyState
          title="Your story starts with a song."
          body="Import local audio files to build your offline library."
          action={<ImportButton variant="primary" label="Import Music" />}
        />
      </section>
    )
  }

  return (
    <section className="home">
      {header}
      <div className="greeting">
        <div>
          <h1 className="display">{greeting(new Date().getHours())}</h1>
          <p className="muted">
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} offline{total > 0 ? ` · ${formatTotalDuration(total)}` : ''}
          </p>
        </div>
        <ImportButton />
      </div>

      {recent.length ? (
        <section className="block" aria-labelledby="h-recent">
          <div className="block__head">
            <h2 id="h-recent">Recently Played</h2>
          </div>
          <div className="carousel">
            {recent.map((t) => (
              <TrackCard key={t.id} track={t} size="lg" onPlay={() => playFrom(recent.map((r) => r.id), t.id, 'Recently Played')} />
            ))}
          </div>
        </section>
      ) : null}

      {favorites.length ? (
        <section className="block" aria-labelledby="h-fav">
          <div className="block__head">
            <h2 id="h-fav">Favorites</h2>
            <button
              type="button"
              className="link"
              onClick={() => {
                useUi.getState().setLibrary({ libraryFilter: 'favorites', libraryGroup: null, librarySearch: '' })
                navigate({ name: 'library' })
              }}
            >
              See all <Icon name="right" size={16} />
            </button>
          </div>
          <div className="carousel carousel--compact">
            {favorites.map((t) => (
              <TrackCard key={t.id} track={t} size="md" onPlay={() => playFrom(favorites.map((r) => r.id), t.id, 'Favorites')} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="block" aria-labelledby="h-added">
        <div className="block__head">
          <h2 id="h-added">Recently Added</h2>
        </div>
        <div role="list" className="track-list">
          {added.map((t) => (
            <TrackRow
              key={t.id}
              track={t}
              active={t.id === currentId}
              playing={playing}
              showBadge={audioBadge}
              onPlay={() => playFrom(added.map((r) => r.id), t.id, 'Recently Added')}
              onMenu={() => useUi.getState().openDialog({ type: 'track-menu', trackId: t.id, context: 'library' })}
            />
          ))}
        </div>
      </section>
    </section>
  )
}
