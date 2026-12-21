import { useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  const subscribe = (cb: () => void) => {
    if (typeof window.matchMedia !== 'function') return () => {}
    const mq = window.matchMedia(query)
    mq.addEventListener('change', cb)
    return () => mq.removeEventListener('change', cb)
  }
  const get = () => (typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : false)
  return useSyncExternalStore(subscribe, get, () => false)
}

export type Layout = 'mobile' | 'tablet' | 'desktop'

/** mobile < 768px, tablet 768–1199px, desktop >= 1200px (sesuai handoff). */
export function useLayout(): Layout {
  const tablet = useMediaQuery('(min-width: 768px)')
  const desktop = useMediaQuery('(min-width: 1200px)')
  return desktop ? 'desktop' : tablet ? 'tablet' : 'mobile'
}
