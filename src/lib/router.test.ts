import { describe, expect, it } from 'vitest'
import { hrefFor, parseHash, routePath } from './router'

describe('router hash', () => {
  it('mengurai semua rute dan menolak yang tidak dikenal ke Home', () => {
    expect(parseHash('')).toEqual({ name: 'home' })
    expect(parseHash('#/')).toEqual({ name: 'home' })
    expect(parseHash('#/library')).toEqual({ name: 'library' })
    expect(parseHash('#/playlists')).toEqual({ name: 'playlists' })
    expect(parseHash('#/playlists/abc-123')).toEqual({ name: 'playlist', id: 'abc-123' })
    expect(parseHash('#/settings')).toEqual({ name: 'settings' })
    expect(parseHash('#/entah-apa')).toEqual({ name: 'home' })
    expect(parseHash('#/library?x=1')).toEqual({ name: 'library' })
  })

  it('routePath dan parseHash saling berbalik (termasuk id yang perlu di-encode)', () => {
    for (const r of [
      { name: 'home' },
      { name: 'library' },
      { name: 'playlists' },
      { name: 'settings' },
      { name: 'playlist', id: 'a b/c' },
    ] as const) {
      expect(parseHash(hrefFor(r))).toEqual(r)
    }
    expect(routePath({ name: 'playlist', id: 'a b/c' })).toBe('/playlists/a%20b%2Fc')
  })
})
