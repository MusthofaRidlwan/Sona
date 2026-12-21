import { useMemo } from 'react'
import { usePlayer } from '../../lib/store'
import { usePlaylists } from '../../lib/playlistsStore'
import { distinctCovers, formatTotalDuration, totalDuration, tracksByIds } from '../../lib/libraryView'
import { hrefFor, navigate } from '../../lib/router'
import { playFrom, useUi } from '../../lib/ui'
import type { PlaylistRecord } from '../../lib/db'
import { Button, EmptyState, IconButton } from '../primitives'
import { CoverCollage } from '../Cover'
import { TrackRow } from '../TrackRow'
import { useTrackMap } from '../hooks'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export function PlaylistArt({ playlist, className = '' }: { playlist: PlaylistRecord; className?: string }) {
  const map = useTrackMap()
  const covers = useMemo(() => distinctCovers(tracksByIds(playlist.trackIds, map)), [playlist.trackIds, map])
  return <CoverCollage covers={covers} className={className} />
}

export function Playlists() {
  const playlists = usePlaylists((s) => s.playlists)
  const openForm = () => useUi.getState().openDialog({ type: 'playlist-form', onCreated: (p) => navigate({ name: 'playlist', id: p.id }) })

  return (
    <section>
      <header className="page-head">
        <h1 className="page-title">Playlists</h1>
        <Button variant="secondary" icon="plus" onClick={openForm}>
          New Playlist
        </Button>
      </header>
      {playlists.length ? (
        <ul className="grid grid--playlists">
          {playlists.map((p) => (
            <li key={p.id}>
              <a className="card card--grid" href={hrefFor({ name: 'playlist', id: p.id })}>
                <PlaylistArt playlist={p} className="card__art" />
                <span className="card__title">{p.name}</span>
                <span className="card__sub">{plural(p.trackIds.length, 'song', 'songs')}</span>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState
          icon="playlists"
          title="Curate your own chapters."
          body="Group your favorite tracks into a playlist."
          action={
            <Button variant="primary" icon="plus" onClick={openForm}>
              Create Playlist
            </Button>
          }
        />
      )}
    </section>
  )
}

export function PlaylistDetail({ id }: { id: string }) {
  const playlist = usePlaylists((s) => s.playlists.find((p) => p.id === id))
  const loaded = usePlaylists((s) => s.loaded)
  const currentId = usePlayer((s) => s.currentId)
  const playing = usePlayer((s) => s.playing)
  const audioBadge = useUi((s) => s.audioBadge)
  const map = useTrackMap()

  if (!playlist) {
    return loaded ? (
      <EmptyState
        icon="playlists"
        title="Playlist not found."
        body="It may have been deleted."
        action={
          <Button variant="secondary" onClick={() => navigate({ name: 'playlists' })}>
            Back to Playlists
          </Button>
        }
      />
    ) : null
  }

  const tracks = tracksByIds(playlist.trackIds, map)
  const missing = playlist.trackIds.length - tracks.length
  const ids = tracks.map((t) => t.id)
  const duration = totalDuration(tracks)

  const play = (shuffle: boolean) => {
    if (!ids.length) return
    const player = usePlayer.getState()
    if (shuffle !== player.shuffle) player.toggleShuffle()
    const start = shuffle ? ids[Math.floor(Math.random() * ids.length)] : ids[0]
    playFrom(ids, start, playlist.name)
  }

  const openMenu = () =>
    useUi.getState().openDialog({
      type: 'confirm',
      title: `Delete “${playlist.name}”?`,
      message: 'The playlist will be removed. The songs stay in your library.',
      confirmLabel: 'Delete playlist',
      danger: true,
      onConfirm: async () => {
        await usePlaylists.getState().remove(playlist.id)
        navigate({ name: 'playlists' })
        useUi.getState().showToast('Playlist deleted')
      },
    })

  return (
    <section className="playlist-detail">
      <div className="subhead">
        <IconButton icon="left" label="Back to Playlists" onClick={() => navigate({ name: 'playlists' })} />
        <span className="subhead__spacer" />
        <IconButton icon="edit" label="Edit playlist" onClick={() => useUi.getState().openDialog({ type: 'playlist-form', playlistId: playlist.id })} />
        <IconButton icon="trash" label="Delete playlist" onClick={openMenu} />
      </div>
      <header className="detail-head">
        <PlaylistArt playlist={playlist} className="detail-head__art" />
        <div className="detail-head__text">
          <h1 className="page-title">{playlist.name}</h1>
          {playlist.description ? <p className="detail-head__desc">{playlist.description}</p> : null}
          <p className="muted">
            {plural(tracks.length, 'song', 'songs')}
            {duration > 0 ? ` · ${formatTotalDuration(duration)}` : ''}
          </p>
          <div className="detail-head__actions">
            <Button variant="primary" icon="play" disabled={!ids.length} onClick={() => play(false)}>
              Play All
            </Button>
            <Button variant="secondary" icon="shuffle" disabled={!ids.length} onClick={() => play(true)}>
              Shuffle
            </Button>
          </div>
        </div>
      </header>

      {missing > 0 ? <p className="note">{plural(missing, 'song is', 'songs are')} no longer in your library and hidden here.</p> : null}

      {tracks.length ? (
        <div role="list" className="track-list" aria-label={`Songs in ${playlist.name}`}>
          {tracks.map((t) => (
            <TrackRow
              key={t.id}
              track={t}
              active={t.id === currentId}
              playing={playing}
              showBadge={audioBadge}
              onPlay={() => playFrom(ids, t.id, playlist.name)}
              onMenu={() => useUi.getState().openDialog({ type: 'track-menu', trackId: t.id, context: 'playlist', playlistId: playlist.id })}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          title="This playlist is empty."
          body="Open a track’s menu in your library and choose Add to Playlist."
          action={
            <Button variant="secondary" onClick={() => navigate({ name: 'library' })}>
              Browse Library
            </Button>
          }
        />
      )}
    </section>
  )
}
