import { useState } from 'react'
import { usePlayer } from '../lib/store'
import { useUi, type Dialog } from '../lib/ui'
import { useFavorites } from '../lib/favoritesStore'
import { usePlaylists } from '../lib/playlistsStore'
import { useQueue } from '../lib/queue'
import { addToQueue, moveQueueItem, playNext, removeTrackFromLibrary, toggleFavorite } from '../lib/actions'
import { formatDuration } from '../lib/libraryView'
import { getAudioFormat } from '../lib/audioFormat'
import { formatBytes } from '../lib/format'
import { Button, Sheet } from './primitives'
import { Icon, type IconName } from './icons'
import { useTrackMap } from './hooks'
import { Cover } from './Cover'

const toast = (m: string) => useUi.getState().showToast(m)

function Confirm({ d, onClose }: { d: Extract<Dialog, { type: 'confirm' }>; onClose: () => void }) {
  const [busy, setBusy] = useState(false)
  return (
    <Sheet label={d.title} onClose={onClose} className="sheet--compact">
      <h2 className="sheet__title">{d.title}</h2>
      <p className="sheet__body">{d.message}</p>
      <div className="sheet__actions">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="primary"
          danger={d.danger}
          loading={busy}
          onClick={async () => {
            setBusy(true)
            try {
              await d.onConfirm()
            } catch (e) {
              toast(`Something went wrong: ${e instanceof Error ? e.message : String(e)}`)
            } finally {
              onClose()
            }
          }}
        >
          {d.confirmLabel}
        </Button>
      </div>
    </Sheet>
  )
}

function PlaylistForm({ d, onClose }: { d: Extract<Dialog, { type: 'playlist-form' }>; onClose: () => void }) {
  const existing = usePlaylists((s) => s.playlists.find((p) => p.id === d.playlistId))
  const [name, setName] = useState(existing?.name ?? '')
  const [description, setDescription] = useState(existing?.description ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const editing = !!d.playlistId

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setError('Give your playlist a name.')
    setBusy(true)
    try {
      const store = usePlaylists.getState()
      if (editing) {
        await store.update(d.playlistId!, { name, description })
        toast('Playlist updated')
      } else {
        const created = await store.create(name, description, d.initialTrackIds ?? [])
        toast(d.initialTrackIds?.length ? `Added to “${created.name}”` : 'Playlist created')
        d.onCreated?.(created)
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  return (
    <Sheet label={editing ? 'Edit playlist' : 'New playlist'} onClose={onClose} className="sheet--compact">
      <form onSubmit={submit} className="form">
        <h2 className="sheet__title">{editing ? 'Edit playlist' : 'New playlist'}</h2>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(e) => (setName(e.target.value), setError(null))} maxLength={80} placeholder="Morning walk" autoFocus aria-invalid={!!error} aria-describedby={error ? 'pl-error' : undefined} />
        </label>
        <label className="field">
          <span>Description (optional)</span>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={240} rows={3} placeholder="What is this playlist for?" />
        </label>
        {error ? (
          <p id="pl-error" className="field__error" role="alert">
            {error}
          </p>
        ) : null}
        <div className="sheet__actions">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" type="submit" loading={busy}>
            {editing ? 'Save changes' : 'Create playlist'}
          </Button>
        </div>
      </form>
    </Sheet>
  )
}

function AddToPlaylist({ d, onClose }: { d: Extract<Dialog, { type: 'add-to-playlist' }>; onClose: () => void }) {
  const playlists = usePlaylists((s) => s.playlists)
  const [error, setError] = useState<string | null>(null)

  const add = async (id: string, name: string) => {
    try {
      const r = await usePlaylists.getState().addTracks(id, d.trackIds)
      toast(r.added.length ? `Added to “${name}”` : `Already in “${name}”`)
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <Sheet label="Add to playlist" onClose={onClose}>
      <h2 className="sheet__title">Add to playlist</h2>
      {error ? (
        <p className="field__error" role="alert">
          {error}
        </p>
      ) : null}
      <ul className="menu" role="menu">
        <li role="none">
          <button
            type="button"
            role="menuitem"
            className="menu__item"
            onClick={() => {
              onClose()
              useUi.getState().openDialog({ type: 'playlist-form', initialTrackIds: d.trackIds })
            }}
          >
            <Icon name="plus" size={20} />
            New playlist
          </button>
        </li>
        {playlists.map((p) => {
          const has = d.trackIds.every((id) => p.trackIds.includes(id))
          return (
            <li role="none" key={p.id}>
              <button type="button" role="menuitem" className="menu__item" onClick={() => add(p.id, p.name)}>
                <Icon name={has ? 'check' : 'playlists'} size={20} />
                <span className="menu__label">{p.name}</span>
                <span className="menu__meta">{p.trackIds.length}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {!playlists.length ? <p className="sheet__body">You don’t have any playlists yet. Create one to get started.</p> : null}
    </Sheet>
  )
}

function TrackInfo({ d, onClose }: { d: Extract<Dialog, { type: 'track-info' }>; onClose: () => void }) {
  const track = useTrackMap().get(d.trackId)
  if (!track) return null
  const file = track.file as Blob & { name?: string }
  const rows: [string, string][] = [
    ['Title', track.title],
    ['Artist', track.artist],
    ['Album', track.album],
    ['Duration', formatDuration(track.duration)],
    ['Format', getAudioFormat(track.file) ?? 'Unknown'],
    ['Size', formatBytes(track.file.size)],
    ['Added', track.addedAt ? new Date(track.addedAt).toLocaleDateString() : 'Unknown'],
  ]
  if (file.name) rows.push(['File', file.name])
  return (
    <Sheet label="Track info" onClose={onClose}>
      <div className="info-head">
        <Cover blob={track.cover} className="info-head__cover" />
        <h2 className="sheet__title">{track.title}</h2>
      </div>
      <dl className="info-list">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="sheet__actions">
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      </div>
    </Sheet>
  )
}

interface MenuItem {
  key: string
  label: string
  icon: IconName
  danger?: boolean
  disabled?: boolean
  run: () => void
}

function TrackMenu({ d, onClose }: { d: Extract<Dialog, { type: 'track-menu' }>; onClose: () => void }) {
  const track = useTrackMap().get(d.trackId)
  const isFavorite = useFavorites((s) => s.set.has(d.trackId))
  const playlist = usePlaylists((s) => s.playlists.find((p) => p.id === d.playlistId))
  const queueLength = useQueue((s) => s.trackIds.length)
  if (!track) return null

  const items: MenuItem[] = []
  const after = (fn: () => void) => () => {
    onClose()
    fn()
  }

  if (d.context === 'queue' && d.queuePosition != null) {
    const pos = d.queuePosition
    const current = useQueue.getState().index
    items.push({ key: 'play', label: 'Play now', icon: 'play', run: after(() => usePlayer.getState().playQueueItem(pos)) })
    items.push({ key: 'up', label: 'Move up', icon: 'arrowUp', disabled: current == null ? pos <= 0 : pos <= current + 1, run: after(() => moveQueueItem(pos, -1)) })
    items.push({ key: 'down', label: 'Move down', icon: 'arrowDown', disabled: pos >= queueLength - 1, run: after(() => moveQueueItem(pos, 1)) })
  } else if (d.context !== 'now') {
    items.push({ key: 'next', label: 'Play Next', icon: 'playNext', run: after(() => playNext(track.id)) })
    items.push({ key: 'queue', label: 'Add to Queue', icon: 'addToQueue', run: after(() => addToQueue(track.id)) })
  }
  items.push({
    key: 'playlist',
    label: 'Add to Playlist',
    icon: 'addToPlaylist',
    run: after(() => useUi.getState().openDialog({ type: 'add-to-playlist', trackIds: [track.id] })),
  })
  items.push({ key: 'fav', label: isFavorite ? 'Remove from Favorites' : 'Add to Favorites', icon: 'heart', run: after(() => void toggleFavorite(track.id)) })

  if (d.context === 'playlist' && playlist) {
    const index = playlist.trackIds.indexOf(track.id)
    items.push({ key: 'pl-up', label: 'Move up', icon: 'arrowUp', disabled: index <= 0, run: after(() => void usePlaylists.getState().move(playlist.id, index, index - 1).catch((e) => toast(String(e.message ?? e)))) })
    items.push({ key: 'pl-down', label: 'Move down', icon: 'arrowDown', disabled: index < 0 || index >= playlist.trackIds.length - 1, run: after(() => void usePlaylists.getState().move(playlist.id, index, index + 1).catch((e) => toast(String(e.message ?? e)))) })
    items.push({
      key: 'pl-remove',
      label: 'Remove from this playlist',
      icon: 'x',
      run: after(() => void usePlaylists.getState().removeTrack(playlist.id, track.id).then(() => toast('Removed from playlist'))),
    })
  }
  if (d.context === 'queue' && d.queuePosition != null) {
    const pos = d.queuePosition
    items.push({ key: 'q-remove', label: 'Remove from queue', icon: 'x', run: after(() => useQueue.getState().removeAt(pos)) })
  }
  items.push({ key: 'info', label: 'View Track Info', icon: 'info', run: after(() => useUi.getState().openDialog({ type: 'track-info', trackId: track.id })) })
  if (d.context === 'library' || d.context === 'playlist' || d.context === 'now') {
    items.push({ key: 'remove', label: 'Remove from Library', icon: 'trash', danger: true, run: after(() => removeTrackFromLibrary(track.id)) })
  }

  return (
    <Sheet label={`Actions for ${track.title}`} onClose={onClose}>
      <div className="menu-head">
        <Cover blob={track.cover} className="menu-head__cover" />
        <div className="menu-head__text">
          <strong>{track.title}</strong>
          <span>{track.artist}</span>
        </div>
      </div>
      <ul className="menu" role="menu">
        {items.map((it) => (
          <li role="none" key={it.key}>
            <button type="button" role="menuitem" className={`menu__item${it.danger ? ' is-danger' : ''}`} disabled={it.disabled} onClick={it.run}>
              <Icon name={it.icon} size={20} filled={it.key === 'fav' && isFavorite} />
              <span className="menu__label">{it.label}</span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

export function ModalHost() {
  const dialog = useUi((s) => s.dialog)
  const close = useUi((s) => s.closeDialog)
  if (!dialog) return null
  switch (dialog.type) {
    case 'confirm':
      return <Confirm d={dialog} onClose={close} />
    case 'playlist-form':
      return <PlaylistForm d={dialog} onClose={close} />
    case 'add-to-playlist':
      return <AddToPlaylist d={dialog} onClose={close} />
    case 'track-menu':
      return <TrackMenu d={dialog} onClose={close} />
    case 'track-info':
      return <TrackInfo d={dialog} onClose={close} />
  }
}

