import { useEffect, useMemo, useRef } from 'react'
import { usePlayer } from '../../lib/store'
import { useFavorites } from '../../lib/favoritesStore'
import { usePlayStats } from '../../lib/playStats'
import { getAudioFormat } from '../../lib/audioFormat'
import { groupTracks, SORT_OPTIONS, visibleTracks, type LibraryFilter, type TrackGroup } from '../../lib/libraryView'
import { playFrom, useUi } from '../../lib/ui'
import { Button, Chip, EmptyState, IconButton, SearchBar, Sheet } from '../primitives'
import { ImportButton } from '../ImportButton'
import { TrackRow } from '../TrackRow'
import { Cover } from '../Cover'
import { Icon } from '../icons'
import { useState } from 'react'

const FILTERS: { key: LibraryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'favorites', label: 'Favorites' },
  { key: 'albums', label: 'Albums' },
  { key: 'artists', label: 'Artists' },
  { key: 'flac', label: 'FLAC' },
]

function GroupList({ groups, kind }: { groups: TrackGroup[]; kind: 'album' | 'artist' }) {
  if (!groups.length) return <EmptyState title="Nothing here yet." body={`No ${kind}s match your search.`} />
  return (
    <ul className={kind === 'album' ? 'grid grid--albums' : 'group-list'}>
      {groups.map((g) => (
        <li key={g.key}>
          <button
            type="button"
            className={kind === 'album' ? 'card card--grid' : 'group-row'}
            onClick={() => useUi.getState().setLibrary({ libraryGroup: { kind, key: g.key } })}
            aria-label={`${g.name}, ${g.count} ${g.count === 1 ? 'song' : 'songs'}`}
          >
            <Cover blob={g.coverTrack?.cover} className={kind === 'album' ? 'card__art' : 'group-row__art'} />
            <span className={kind === 'album' ? 'card__title' : 'group-row__name'}>{g.name}</span>
            <span className={kind === 'album' ? 'card__sub' : 'group-row__count'}>
              {kind === 'album' && g.subtitle ? `${g.subtitle} · ` : ''}
              {g.count} {g.count === 1 ? 'song' : 'songs'}
            </span>
          </button>
        </li>
      ))}
    </ul>
  )
}

export function Library() {
  const tracks = usePlayer((s) => s.tracks)
  const currentId = usePlayer((s) => s.currentId)
  const playing = usePlayer((s) => s.playing)
  const favoriteSet = useFavorites((s) => s.set)
  const counts = usePlayStats((s) => s.stats.counts)
  const { libraryFilter: filter, librarySearch: query, librarySort: sort, libraryGroup: group, audioBadge, focusSearch } = useUi()
  const setLibrary = useUi((s) => s.setLibrary)
  const [sortOpen, setSortOpen] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (focusSearch) {
      searchRef.current?.focus()
      useUi.setState({ focusSearch: false })
    }
  }, [focusSearch])

  const hasFlac = useMemo(() => tracks.some((t) => getAudioFormat(t.file) === 'FLAC'), [tracks])
  const filters = FILTERS.filter((f) => f.key !== 'flac' || hasFlac) // chip FLAC hanya jika ada lagu FLAC yang terdeteksi
  const activeFilter = filters.some((f) => f.key === filter) ? filter : 'all'

  const showGroups = (activeFilter === 'albums' || activeFilter === 'artists') && !group
  const list = useMemo(
    () => visibleTracks(tracks, { query, filter: activeFilter, favoriteIds: favoriteSet, group, sort, counts }),
    [tracks, query, activeFilter, favoriteSet, group, sort, counts],
  )
  const groups = useMemo(
    () => (showGroups ? groupTracks(tracks, activeFilter === 'albums' ? 'album' : 'artist', query) : []),
    [showGroups, tracks, activeFilter, query],
  )
  const groupName = group ? (tracks.find((t) => (group.kind === 'album' ? t.album : t.artist).trim().toLowerCase() === group.key)?.[group.kind] ?? group.key) : ''
  const sourceLabel = group ? groupName : activeFilter === 'favorites' ? 'Favorites' : query ? 'Search results' : 'Library'

  const head = (
    <header className="page-head">
      <div className="page-head__title">
        <h1 className="page-title">Library</h1>
        <span className="muted">
          {tracks.length} {tracks.length === 1 ? 'song' : 'songs'}
        </span>
      </div>
      <ImportButton />
    </header>
  )

  if (!tracks.length) {
    return (
      <section>
        {head}
        <EmptyState title="Your story starts with a song." body="Import local audio files to build your offline library." action={<ImportButton variant="primary" label="Import Music" />} />
      </section>
    )
  }

  return (
    <section>
      {head}
      <div className="toolbar">
        <SearchBar value={query} onChange={(v) => setLibrary({ librarySearch: v })} placeholder="Search in your library…" inputRef={searchRef} />
        <div className="filters">
          <div className="chips" role="group" aria-label="Filter library">
            {filters.map((f) => (
              <Chip key={f.key} label={f.label} active={activeFilter === f.key} onClick={() => setLibrary({ libraryFilter: f.key, libraryGroup: null })} />
            ))}
          </div>
          {!showGroups ? (
            <button type="button" className="chip chip--sort" onClick={() => setSortOpen(true)} aria-haspopup="dialog">
              <Icon name="sort" size={16} /> Sort
            </button>
          ) : null}
        </div>
      </div>

      {group ? (
        <div className="subhead">
          <IconButton icon="left" label={`Back to ${group.kind === 'album' ? 'albums' : 'artists'}`} onClick={() => setLibrary({ libraryGroup: null })} />
          <h2 className="subhead__title">{groupName}</h2>
          {list.length ? (
            <Button variant="secondary" icon="play" onClick={() => playFrom(list.map((t) => t.id), list[0].id, sourceLabel)}>
              Play
            </Button>
          ) : null}
        </div>
      ) : null}

      {showGroups ? (
        <GroupList groups={groups} kind={activeFilter === 'albums' ? 'album' : 'artist'} />
      ) : list.length ? (
        <div role="list" className="track-list" aria-label="Tracks">
          {list.map((t) => (
            <TrackRow
              key={t.id}
              track={t}
              active={t.id === currentId}
              playing={playing}
              showBadge={audioBadge}
              onPlay={() => playFrom(list.map((r) => r.id), t.id, sourceLabel)}
              onMenu={() => useUi.getState().openDialog({ type: 'track-menu', trackId: t.id, context: 'library' })}
            />
          ))}
        </div>
      ) : query ? (
        <EmptyState
          icon="search"
          title={`No tracks match “${query}”.`}
          body="Try another title, artist, or clear filters."
          action={
            <Button variant="secondary" onClick={() => setLibrary({ librarySearch: '', libraryFilter: 'all', libraryGroup: null })}>
              Clear Search
            </Button>
          }
        />
      ) : activeFilter === 'favorites' ? (
        <EmptyState icon="heart" title="No favorites yet." body="Tap the heart on a track to keep it close." />
      ) : (
        <EmptyState icon="search" title="Nothing to show." body="Try another filter." action={<Button variant="secondary" onClick={() => setLibrary({ libraryFilter: 'all', libraryGroup: null })}>Show all</Button>} />
      )}

      {sortOpen ? (
        <Sheet label="Sort tracks" onClose={() => setSortOpen(false)}>
          <h2 className="sheet__title">Sort by</h2>
          <ul className="menu" role="menu">
            {SORT_OPTIONS.map((o) => (
              <li role="none" key={o.key}>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={sort === o.key}
                  className={`menu__item${sort === o.key ? ' is-selected' : ''}`}
                  onClick={() => {
                    setLibrary({ librarySort: o.key })
                    setSortOpen(false)
                  }}
                >
                  <Icon name={sort === o.key ? 'check' : 'sort'} size={20} />
                  <span className="menu__label">{o.label}</span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
    </section>
  )
}
