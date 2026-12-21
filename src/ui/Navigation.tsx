import { hrefFor, navigate, type Route } from '../lib/router'
import { useUi } from '../lib/ui'
import { Icon, LeafMark, type IconName } from './icons'
import { ImportButton } from './ImportButton'

const ITEMS: { route: Route; label: string; icon: IconName; match: Route['name'][] }[] = [
  { route: { name: 'home' }, label: 'Home', icon: 'home', match: ['home'] },
  { route: { name: 'library' }, label: 'Library', icon: 'library', match: ['library'] },
  { route: { name: 'playlists' }, label: 'Playlists', icon: 'playlists', match: ['playlists', 'playlist'] },
  { route: { name: 'settings' }, label: 'Settings', icon: 'settings', match: ['settings'] },
]

export function BottomNav({ route }: { route: Route }) {
  return (
    <nav className="bottom-nav" aria-label="Primary">
      {ITEMS.map((it) => {
        const active = it.match.includes(route.name)
        return (
          <a key={it.label} href={hrefFor(it.route)} className={`bottom-nav__item${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined}>
            <Icon name={it.icon} size={24} />
            <span>{it.label}</span>
            <i className="bottom-nav__dot" aria-hidden="true" />
          </a>
        )
      })}
    </nav>
  )
}

export function Sidebar({ route }: { route: Route }) {
  const filter = useUi((s) => s.libraryFilter)
  const favoritesActive = route.name === 'library' && filter === 'favorites'
  return (
    <aside className="sidebar">
      <div className="sidebar__brand">
        <LeafMark size={30} />
        <div>
          <span className="brand-word">Sona</span>
          <span className="sidebar__tag">Every Song, Your Story.</span>
        </div>
      </div>
      <nav aria-label="Primary" className="sidebar__nav">
        {ITEMS.map((it) => {
          const active = it.match.includes(route.name) && !(it.route.name === 'library' && favoritesActive)
          return (
            <a key={it.label} href={hrefFor(it.route)} className={`sidebar__item${active ? ' is-active' : ''}`} aria-current={active ? 'page' : undefined}>
              <Icon name={it.icon} size={20} />
              {it.label}
            </a>
          )
        })}
        <button
          type="button"
          className={`sidebar__item${favoritesActive ? ' is-active' : ''}`}
          onClick={() => {
            useUi.getState().setLibrary({ libraryFilter: 'favorites', libraryGroup: null, librarySearch: '' })
            navigate({ name: 'library' })
          }}
        >
          <Icon name="heart" size={20} />
          Favorites
        </button>
      </nav>
      <div className="sidebar__foot">
        <ImportButton label="Import Music" />
      </div>
    </aside>
  )
}
