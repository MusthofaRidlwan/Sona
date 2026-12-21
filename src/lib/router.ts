import { useSyncExternalStore } from 'react'

export type Route =
  | { name: 'home' }
  | { name: 'library' }
  | { name: 'playlists' }
  | { name: 'playlist'; id: string }
  | { name: 'settings' }

/** Route berbasis hash (#/library): aman untuk GitHub Pages dan tanpa fallback 404.html. */
export function parseHash(hash: string): Route {
  const path = hash.replace(/^#/, '').split('?')[0]
  const parts = path.split('/').filter(Boolean)
  switch (parts[0]) {
    case 'library':
      return { name: 'library' }
    case 'playlists':
      return parts[1] ? { name: 'playlist', id: decodeURIComponent(parts[1]) } : { name: 'playlists' }
    case 'settings':
      return { name: 'settings' }
    default:
      return { name: 'home' }
  }
}

export function routePath(route: Route): string {
  switch (route.name) {
    case 'library':
      return '/library'
    case 'playlists':
      return '/playlists'
    case 'playlist':
      return `/playlists/${encodeURIComponent(route.id)}`
    case 'settings':
      return '/settings'
    default:
      return '/'
  }
}

export const hrefFor = (route: Route) => `#${routePath(route)}`

export function navigate(route: Route) {
  window.location.hash = routePath(route)
}

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

let cachedHash = ''
let cachedRoute: Route = { name: 'home' }
function snapshot(): Route {
  const hash = window.location.hash
  if (hash !== cachedHash) {
    cachedHash = hash
    cachedRoute = parseHash(hash)
  }
  return cachedRoute
}

export function useRoute(): Route {
  return useSyncExternalStore(subscribe, snapshot, () => ({ name: 'home' }) as Route)
}
