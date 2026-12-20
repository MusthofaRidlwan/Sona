import { useEffect, useMemo, useRef, useState } from 'react'
import { usePlayer } from './lib/store'
import { useQueue } from './lib/queue'
import { useSettings, type ThemePreference } from './lib/settings'
import { useAudio } from './lib/useAudio'
import { useAppStatus, refreshStorage, storageWarning } from './lib/appStatus'
import { initPersistence } from './lib/persistence'
import { getFavoriteIds, toggleFavorite } from './lib/favorites'
import {
  addTracksToPlaylist,
  createPlaylist,
  deletePlaylist,
  listPlaylists,
  removeTrackFromPlaylist,
} from './lib/playlists'
import type { PlaylistRecord, Track } from './lib/db'
import { formatBytes } from './lib/format'
import { PlaylistCollage, TrackCover } from './components/TrackCover'
import { MiniPlayer } from './components/MiniPlayer'
import { NowPlayingView } from './components/NowPlayingView'
import { QueueSheet } from './components/QueueSheet'
import { LyricsView } from './components/LyricsView'
import {
  IconClose,
  IconHeart,
  IconHome,
  IconLibrary,
  IconMore,
  IconPlaylists,
  IconPlus,
  IconSearch,
  IconSettings,
  IconWave,
  formatTime,
  formatTotalDuration,
} from './components/Icons'

type Tab = 'home' | 'library' | 'playlists' | 'settings'
type LibFilter = 'all' | 'favorites' | 'albums' | 'artists'
type SortKey = 'recent' | 'title' | 'artist' | 'duration'

function greetingByHour() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export default function App() {
  const tracks = usePlayer((s) => s.tracks)
  const currentId = usePlayer((s) => s.currentId)
  const playing = usePlayer((s) => s.playing)
  const shuffle = usePlayer((s) => s.shuffle)
  const repeat = usePlayer((s) => s.repeat)
  const importing = usePlayer((s) => s.importing)
  const notice = usePlayer((s) => s.notice)
  const loadPlayer = usePlayer((s) => s.load)
  const addFiles = usePlayer((s) => s.add)
  const removeTrack = usePlayer((s) => s.remove)
  const playList = usePlayer((s) => s.playList)
  const playQueueItem = usePlayer((s) => s.playQueueItem)
  const setPlaying = usePlayer((s) => s.setPlaying)
  const nextTrack = usePlayer((s) => s.next)
  const prevTrack = usePlayer((s) => s.prev)
  const toggleShuffle = usePlayer((s) => s.toggleShuffle)
  const cycleRepeat = usePlayer((s) => s.cycleRepeat)
  const dismissNotice = usePlayer((s) => s.dismissNotice)

  const queueIds = useQueue((s) => s.trackIds)
  const queueIndex = useQueue((s) => s.index)
  const loadQueue = useQueue((s) => s.load)
  const enqueue = useQueue((s) => s.enqueue)
  const removeQueueAt = useQueue((s) => s.removeAt)
  const moveQueue = useQueue((s) => s.move)
  const clearQueue = useQueue((s) => s.clear)

  const settings = useSettings((s) => s.settings)
  const loadSettings = useSettings((s) => s.load)
  const updateSettings = useSettings((s) => s.update)

  const storage = useAppStatus((s) => s.storage)
  const { bind, time, seek, current } = useAudio()

  const fileInputRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<Tab>('home')
  const [contextLabel, setContextLabel] = useState('Library')
  const [favIds, setFavIds] = useState<string[]>([])
  const [playlists, setPlaylists] = useState<PlaylistRecord[]>([])
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null)

  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<LibFilter>('all')
  const [sort, setSort] = useState<SortKey>('recent')

  const [showNow, setShowNow] = useState(false)
  const [showQueue, setShowQueue] = useState(false)
  const [showLyrics, setShowLyrics] = useState(false)
  const [menuTrack, setMenuTrack] = useState<Track | null>(null)
  const [showNewPlaylist, setShowNewPlaylist] = useState(false)
  const [newPlName, setNewPlName] = useState('')
  const [newPlDesc, setNewPlDesc] = useState('')
  const [volume, setVolume] = useState(1)

  const refreshMeta = async () => {
    try {
      const [f, p] = await Promise.all([getFavoriteIds(), listPlaylists()])
      setFavIds(f)
      setPlaylists(p)
    } catch {
      // Abaikan jika store belum siap
    }
  }

  useEffect(() => {
    void loadPlayer()
    void loadQueue()
    void loadSettings()
    void refreshStorage(true)
    void initPersistence()
    void refreshMeta()
  }, [loadPlayer, loadQueue, loadSettings])

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme)
  }, [settings.theme])

  useEffect(() => {
    const audioEl = bind.ref.current
    if (audioEl) audioEl.volume = volume
  }, [volume, bind.ref])

  const tracksById = useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks])
  const favSet = useMemo(() => new Set(favIds), [favIds])
  const totalSeconds = useMemo(() => tracks.reduce((sum, t) => sum + (t.duration || 0), 0), [tracks])

  const recentlyAdded = useMemo(
    () => [...tracks].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0)),
    [tracks],
  )
  const favoriteTracks = useMemo(
    () => favIds.map((id) => tracksById.get(id)).filter((t): t is Track => Boolean(t)),
    [favIds, tracksById],
  )

  const filteredTracks = useMemo(() => {
    let list = filter === 'favorites' ? favoriteTracks : tracks
    const q = query.trim().toLowerCase()
    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q),
      )
    }
    const copy = [...list]
    if (sort === 'recent') copy.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0))
    if (sort === 'title') copy.sort((a, b) => a.title.localeCompare(b.title))
    if (sort === 'artist') copy.sort((a, b) => a.artist.localeCompare(b.artist))
    if (sort === 'duration') copy.sort((a, b) => (b.duration || 0) - (a.duration || 0))
    return copy
  }, [tracks, favoriteTracks, filter, query, sort])

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) ?? null,
    [playlists, activePlaylistId],
  )

  const handleToggleFav = async (trackId: string) => {
    try {
      await toggleFavorite(trackId)
      setFavIds(await getFavoriteIds())
    } catch {
      // Abaikan error jika track sudah terhapus
    }
  }

  const handleImportClick = () => fileInputRef.current?.click()

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files
    if (files && files.length) {
      await addFiles(files)
      await refreshMeta()
    }
    e.target.value = ''
  }

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!newPlName.trim()) return
    await createPlaylist(newPlName, newPlDesc)
    setNewPlName('')
    setNewPlDesc('')
    setShowNewPlaylist(false)
    setPlaylists(await listPlaylists())
  }

  const playWithContext = (ids: string[], startId: string, label: string) => {
    setContextLabel(label)
    playList(ids, startId)
  }

  const warning = storageWarning(storage)

  const renderTrackRow = (t: Track, sourceIds: string[], label: string, onExtraRemove?: () => void) => {
    const isActive = currentId === t.id
    return (
      <li key={t.id} className={`track-row ${isActive ? 'active' : ''}`}>
        <button
          type="button"
          className="track-row-main"
          onClick={() => playWithContext(sourceIds, t.id, label)}
        >
          <div className="track-thumb">
            <TrackCover cover={t.cover} alt={t.title} small />
            {isActive && playing && (
              <div className="track-wave"><IconWave size={16} /></div>
            )}
          </div>
          <div className="track-meta">
            <div className="track-title">{t.title}</div>
            <div className="track-sub">{t.artist} · {t.album}</div>
          </div>
          <span className="track-duration tabular">{formatTime(t.duration)}</span>
        </button>
        {onExtraRemove ? (
          <button type="button" className="icon-btn muted" onClick={onExtraRemove} aria-label={`Remove ${t.title}`}>
            <IconClose size={16} />
          </button>
        ) : (
          <button type="button" className="icon-btn muted" onClick={() => setMenuTrack(t)} aria-label={`More options for ${t.title}`}>
            <IconMore />
          </button>
        )}
      </li>
    )
  }

  const navItems: { id: Tab; label: string; icon: (active: boolean) => React.ReactNode }[] = [
    { id: 'home', label: 'Home', icon: (a) => <IconHome strokeWidth={a ? 2 : 1.75} /> },
    { id: 'library', label: 'Library', icon: (a) => <IconLibrary strokeWidth={a ? 2 : 1.75} /> },
    { id: 'playlists', label: 'Playlists', icon: (a) => <IconPlaylists strokeWidth={a ? 2 : 1.75} /> },
    { id: 'settings', label: 'Settings', icon: (a) => <IconSettings strokeWidth={a ? 2 : 1.75} /> },
  ]

  return (
    <div className="sona-shell">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*,.mp3,.m4a,.aac,.flac,.ogg,.opus,.wav"
        multiple
        hidden
        onChange={handleFilesSelected}
      />

      {/* Desktop Sidebar */}
      <aside className="sona-sidebar" aria-label="Main navigation">
        <h1 className="sidebar-brand">Sona</h1>
        <p className="sidebar-tagline">Every Song, Your Story.</p>
        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`sidebar-btn ${tab === item.id ? 'active' : ''}`}
              onClick={() => {
                setTab(item.id)
                if (item.id !== 'playlists') setActivePlaylistId(null)
              }}
            >
              {item.icon(tab === item.id)}
              {item.label}
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="sona-main">
        <div className="sona-content">
          {(notice || importing) && (
            <div className="sona-notices">
              {importing && (
                <div className="sona-notice">
                  <p>Importing {importing.done} of {importing.total || '…'} tracks…</p>
                </div>
              )}
              {notice && (
                <div className={`sona-notice ${notice.kind}`}>
                  <p>{notice.message}</p>
                  <button type="button" className="btn-pill compact" onClick={dismissNotice}>
                    Dismiss
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'home' && (
            <>
              <header className="sona-topbar">
                <div>
                  <p className="sona-brand-inline" style={{ marginBottom: 4 }}>Sona</p>
                  <h2 className="sona-greeting">{greetingByHour()}</h2>
                  <p className="sona-subtitle">
                    {tracks.length} tracks offline · {formatTotalDuration(totalSeconds)}
                  </p>
                </div>
                <button type="button" className="btn-pill compact" onClick={handleImportClick}>
                  <IconPlus size={16} />
                  Import
                </button>
              </header>

              {tracks.length === 0 ? (
                <div className="empty-state">
                  <h3>Your story starts with a song.</h3>
                  <p>Import local audio files to build your offline library.</p>
                  <button type="button" className="btn-pill primary" onClick={handleImportClick}>
                    <IconPlus size={18} />
                    Import Music
                  </button>
                </div>
              ) : (
                <>
                  <section className="sona-section">
                    <div className="sona-section-head">
                      <h2>Recently Played</h2>
                      <button type="button" className="sona-link-btn" onClick={() => { setFilter('all'); setTab('library') }}>
                        See all →
                      </button>
                    </div>
                    <div className="sona-carousel">
                      {tracks.slice(0, 8).map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          className="art-card"
                          onClick={() => playWithContext(tracks.map((x) => x.id), t.id, 'Library')}
                        >
                          <div className="art-card-media">
                            <TrackCover cover={t.cover} alt={t.title} />
                          </div>
                          <div className="art-card-title">{t.title}</div>
                          <div className="art-card-sub">{t.artist}</div>
                        </button>
                      ))}
                    </div>
                  </section>

                  {favoriteTracks.length > 0 && (
                    <section className="sona-section">
                      <div className="sona-section-head">
                        <h2>Favorites</h2>
                        <button type="button" className="sona-link-btn" onClick={() => { setFilter('favorites'); setTab('library') }}>
                          See all →
                        </button>
                      </div>
                      <div className="sona-carousel">
                        {favoriteTracks.slice(0, 8).map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            className="art-card"
                            onClick={() => playWithContext(favoriteTracks.map((x) => x.id), t.id, 'Favorites')}
                          >
                            <div className="art-card-media">
                              <TrackCover cover={t.cover} alt={t.title} />
                            </div>
                            <div className="art-card-title">{t.title}</div>
                            <div className="art-card-sub">{t.artist}</div>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  <section className="sona-section">
                    <div className="sona-section-head">
                      <h2>Recently Added</h2>
                    </div>
                    <ul className="track-list">
                      {recentlyAdded.slice(0, 5).map((t) =>
                        renderTrackRow(t, recentlyAdded.map((x) => x.id), 'Recently Added'),
                      )}
                    </ul>
                  </section>
                </>
              )}
            </>
          )}

          {tab === 'library' && (
            <>
              <header className="sona-topbar">
                <div>
                  <h2 className="sona-page-title">Library</h2>
                  <p className="sona-subtitle">{tracks.length} songs</p>
                </div>
                <button type="button" className="btn-pill compact" onClick={handleImportClick}>
                  <IconPlus size={16} />
                  Import
                </button>
              </header>

              <div className="library-toolbar">
                <div className="search-box">
                  <IconSearch />
                  <input
                    className="search-input"
                    type="search"
                    placeholder="Search in your library..."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                  {query && (
                    <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
                      <IconClose size={16} />
                    </button>
                  )}
                </div>

                <div className="chips-row">
                  {(['all', 'favorites', 'albums', 'artists'] as LibFilter[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`chip ${filter === f ? 'active' : ''}`}
                      onClick={() => setFilter(f)}
                    >
                      {f[0].toUpperCase() + f.slice(1)}
                    </button>
                  ))}
                  <select
                    className="sort-select"
                    value={sort}
                    onChange={(e) => setSort(e.target.value as SortKey)}
                    aria-label="Sort tracks"
                  >
                    <option value="recent">Recently Added</option>
                    <option value="title">Title A–Z</option>
                    <option value="artist">Artist</option>
                    <option value="duration">Duration</option>
                  </select>
                </div>
              </div>

              {filteredTracks.length === 0 ? (
                <div className="empty-state">
                  <h3>{tracks.length === 0 ? 'Your story starts with a song.' : `No tracks match "${query}".`}</h3>
                  <p>
                    {tracks.length === 0
                      ? 'Import local audio files to build your offline library.'
                      : 'Try another title, artist, or clear filters.'}
                  </p>
                  {tracks.length === 0 ? (
                    <button type="button" className="btn-pill primary" onClick={handleImportClick}>Import Music</button>
                  ) : (
                    <button type="button" className="btn-pill" onClick={() => { setQuery(''); setFilter('all') }}>Clear Search</button>
                  )}
                </div>
              ) : (
                <ul className="track-list">
                  {filteredTracks.map((t) =>
                    renderTrackRow(
                      t,
                      filteredTracks.map((x) => x.id),
                      filter === 'favorites' ? 'Favorites' : 'Library',
                    ),
                  )}
                </ul>
              )}
            </>
          )}

          {tab === 'playlists' && (
            <>
              {activePlaylist ? (
                <>
                  <header className="sona-topbar">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <button type="button" className="btn-pill compact" onClick={() => setActivePlaylistId(null)}>
                        ← Back
                      </button>
                      <div>
                        <h2 className="sona-page-title">{activePlaylist.name}</h2>
                        <p className="sona-subtitle">{activePlaylist.trackIds.length} songs</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn-pill compact danger"
                      onClick={async () => {
                        await deletePlaylist(activePlaylist.id)
                        setActivePlaylistId(null)
                        setPlaylists(await listPlaylists())
                      }}
                    >
                      Delete
                    </button>
                  </header>

                  {activePlaylist.description && (
                    <p className="sona-subtitle" style={{ marginBottom: 16 }}>{activePlaylist.description}</p>
                  )}

                  <div style={{ display: 'flex', gap: 10, marginBottom: 16 }}>
                    <button
                      type="button"
                      className="btn-pill primary compact"
                      disabled={activePlaylist.trackIds.length === 0}
                      onClick={() => playWithContext(activePlaylist.trackIds, activePlaylist.trackIds[0], activePlaylist.name)}
                    >
                      Play All
                    </button>
                  </div>

                  {activePlaylist.trackIds.length === 0 ? (
                    <div className="empty-state">
                      <h3>Playlist is empty.</h3>
                      <p>Open any track menu (⋮) in Library to add songs here.</p>
                    </div>
                  ) : (
                    <ul className="track-list">
                      {activePlaylist.trackIds
                        .map((id) => tracksById.get(id))
                        .filter((t): t is Track => Boolean(t))
                        .map((t) =>
                          renderTrackRow(t, activePlaylist.trackIds, activePlaylist.name, async () => {
                            await removeTrackFromPlaylist(activePlaylist.id, t.id)
                            setPlaylists(await listPlaylists())
                          }),
                        )}
                    </ul>
                  )}
                </>
              ) : (
                <>
                  <header className="sona-topbar">
                    <h2 className="sona-page-title">Playlists</h2>
                    <button type="button" className="btn-pill compact" onClick={() => setShowNewPlaylist(true)}>
                      <IconPlus size={16} />
                      New Playlist
                    </button>
                  </header>

                  {playlists.length === 0 ? (
                    <div className="empty-state">
                      <h3>Curate your own chapters.</h3>
                      <p>Group your favorite tracks into a playlist.</p>
                      <button type="button" className="btn-pill primary" onClick={() => setShowNewPlaylist(true)}>
                        Create Playlist
                      </button>
                    </div>
                  ) : (
                    <div className="playlists-grid">
                      {playlists.map((p) => {
                        const plTracks = p.trackIds
                          .map((id) => tracksById.get(id))
                          .filter((t): t is Track => Boolean(t))
                        return (
                          <button key={p.id} type="button" className="playlist-card" onClick={() => setActivePlaylistId(p.id)}>
                            <div className="playlist-card-art">
                              <PlaylistCollage tracks={plTracks} name={p.name} />
                            </div>
                            <div className="playlist-card-title">{p.name}</div>
                            <div className="playlist-card-sub">{plTracks.length} songs</div>
                          </button>
                        )
                      })}
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {tab === 'settings' && (
            <>
              <header className="sona-topbar">
                <h2 className="sona-page-title">Settings</h2>
              </header>

              <section className="settings-group">
                <h2>Appearance</h2>
                <div className="settings-row">
                  <span>Theme</span>
                  <div className="segmented" role="group" aria-label="Theme preference">
                    {(['system', 'light', 'dark'] as ThemePreference[]).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={settings.theme === opt ? 'active' : ''}
                        onClick={() => void updateSettings({ theme: opt })}
                      >
                        {opt[0].toUpperCase() + opt.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="settings-row">
                  <span>Accent Color</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span className="swatch-dot" aria-hidden="true" />
                    <span className="sona-subtitle">Sage (Default)</span>
                  </div>
                </div>
              </section>

              <section className="settings-group">
                <h2>Library & Storage</h2>
                <div className="settings-row">
                  <span>Import Local Files</span>
                  <button type="button" className="btn-pill compact" onClick={handleImportClick}>
                    <IconPlus size={16} />
                    Import
                  </button>
                </div>
                {storage?.supported && storage.usage != null && storage.quota != null && storage.quota > 0 && (
                  <div style={{ paddingTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                      <span>Storage Used</span>
                      <span className="tabular sona-subtitle">
                        {formatBytes(storage.usage)} of {formatBytes(storage.quota)}
                      </span>
                    </div>
                    <div className="storage-bar">
                      <span style={{ width: `${Math.min(100, (storage.usage / storage.quota) * 100)}%` }} />
                    </div>
                  </div>
                )}
                {warning && (
                  <p style={{ color: 'var(--semantic-warning)', fontSize: 12, marginTop: 10, marginBottom: 0 }}>
                    {warning.message}
                  </p>
                )}
              </section>

              <section className="settings-group">
                <h2>About Sona</h2>
                <div className="settings-row">
                  <div>
                    <div style={{ fontWeight: 600 }}>Sona — Gemini Edition</div>
                    <div className="sona-subtitle">Every Song, Your Story.</div>
                  </div>
                  <span className="badge-sage">Offline Ready</span>
                </div>
              </section>
            </>
          )}
        </div>
      </main>

      {/* Persistent Mini Player */}
      {current && (
        <MiniPlayer
          track={current}
          playing={playing}
          time={time}
          isFav={favSet.has(current.id)}
          volume={volume}
          onVolumeChange={setVolume}
          onTogglePlay={() => setPlaying(!playing)}
          onNext={() => nextTrack()}
          onToggleFav={() => void handleToggleFav(current.id)}
          onOpen={() => setShowNow(true)}
        />
      )}

      {/* Mobile/Tablet Bottom Navigation */}
      <nav className="sona-bottom-nav" aria-label="Bottom navigation">
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`nav-tab ${tab === item.id ? 'active' : ''}`}
            onClick={() => {
              setTab(item.id)
              if (item.id !== 'playlists') setActivePlaylistId(null)
            }}
          >
            {item.icon(tab === item.id)}
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      {/* Now Playing Full Screen */}
      {showNow && current && (
        <NowPlayingView
          track={current}
          contextLabel={contextLabel}
          playing={playing}
          shuffle={shuffle}
          repeat={repeat}
          isFav={favSet.has(current.id)}
          time={time}
          onSeek={seek}
          onTogglePlay={() => setPlaying(!playing)}
          onPrev={prevTrack}
          onNext={() => nextTrack()}
          onToggleShuffle={toggleShuffle}
          onCycleRepeat={cycleRepeat}
          onToggleFav={() => void handleToggleFav(current.id)}
          onOpenQueue={() => setShowQueue(true)}
          onOpenLyrics={() => setShowLyrics(true)}
          onClose={() => setShowNow(false)}
        />
      )}

      {/* Queue Sheet */}
      {showQueue && (
        <QueueSheet
          trackIds={queueIds}
          currentIndex={queueIndex}
          tracksById={tracksById}
          onPlayIndex={(idx) => playQueueItem(idx)}
          onRemoveAt={(idx) => removeQueueAt(idx)}
          onMove={(from, to) => moveQueue(from, to)}
          onClear={() => clearQueue()}
          onClose={() => setShowQueue(false)}
        />
      )}

      {/* Lyrics Sheet */}
      {showLyrics && current && (
        <LyricsView track={current} onClose={() => setShowLyrics(false)} />
      )}

      {/* Track Context Menu Modal */}
      {menuTrack && (
        <div className="overlay-backdrop" onClick={() => setMenuTrack(null)} role="dialog" aria-modal="true">
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-grab" />
            <div className="sheet-header">
              <div style={{ minWidth: 0 }}>
                <h2 style={{ fontSize: 18 }}>{menuTrack.title}</h2>
                <p className="sona-subtitle">{menuTrack.artist}</p>
              </div>
              <button type="button" className="icon-btn" onClick={() => setMenuTrack(null)} aria-label="Close">
                <IconClose />
              </button>
            </div>
            <div className="sheet-body" style={{ display: 'grid', gap: 8 }}>
              <button
                type="button"
                className="btn-pill"
                onClick={() => { enqueue([menuTrack.id], 'next'); setMenuTrack(null) }}
              >
                Play Next
              </button>
              <button
                type="button"
                className="btn-pill"
                onClick={() => { enqueue([menuTrack.id], 'end'); setMenuTrack(null) }}
              >
                Add to Queue
              </button>
              <button
                type="button"
                className="btn-pill"
                onClick={async () => { await handleToggleFav(menuTrack.id); setMenuTrack(null) }}
              >
                <IconHeart size={18} filled={favSet.has(menuTrack.id)} />
                {favSet.has(menuTrack.id) ? 'Remove from Favorites' : 'Add to Favorites'}
              </button>
              {playlists.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="btn-pill"
                  onClick={async () => {
                    await addTracksToPlaylist(p.id, [menuTrack.id])
                    setPlaylists(await listPlaylists())
                    setMenuTrack(null)
                  }}
                >
                  Add to “{p.name}”
                </button>
              ))}
              <button
                type="button"
                className="btn-pill danger"
                onClick={async () => {
                  await removeTrack(menuTrack.id)
                  await refreshMeta()
                  setMenuTrack(null)
                }}
              >
                Remove from Library
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Playlist Modal */}
      {showNewPlaylist && (
        <div className="overlay-backdrop" onClick={() => setShowNewPlaylist(false)} role="dialog" aria-modal="true">
          <form className="sheet-panel" onClick={(e) => e.stopPropagation()} onSubmit={handleCreatePlaylist}>
            <div className="sheet-grab" />
            <div className="sheet-header">
              <h2>New Playlist</h2>
              <button type="button" className="icon-btn" onClick={() => setShowNewPlaylist(false)} aria-label="Close">
                <IconClose />
              </button>
            </div>
            <div className="sheet-body" style={{ display: 'grid', gap: 12 }}>
              <input
                className="search-input"
                style={{ paddingLeft: 14 }}
                placeholder="Playlist name"
                value={newPlName}
                onChange={(e) => setNewPlName(e.target.value)}
                required
              />
              <input
                className="search-input"
                style={{ paddingLeft: 14 }}
                placeholder="Description (optional)"
                value={newPlDesc}
                onChange={(e) => setNewPlDesc(e.target.value)}
              />
              <button type="submit" className="btn-pill primary">Create Playlist</button>
            </div>
          </form>
        </div>
      )}

      <audio {...bind} preload="metadata" />
    </div>
  )
}