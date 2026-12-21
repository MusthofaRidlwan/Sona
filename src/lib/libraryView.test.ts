import { describe, expect, it } from 'vitest'
import type { Track } from './db'
import { getAudioFormat } from './audioFormat'
import {
  distinctCovers,
  formatDuration,
  formatTotalDuration,
  groupTracks,
  inGroup,
  matchesQuery,
  sortTracks,
  tracksByIds,
  visibleTracks,
  type ViewQuery,
} from './libraryView'

const mk = (id: string, patch: Partial<Track> = {}, fileName?: string): Track => ({
  id,
  title: `Lagu ${id}`,
  artist: 'Artis',
  album: 'Album',
  duration: 100,
  addedAt: 0,
  file: fileName ? new File(['x'], fileName) : new Blob(['x']),
  ...patch,
})

const q = (over: Partial<ViewQuery> = {}): ViewQuery => ({
  query: '',
  filter: 'all',
  favoriteIds: new Set(),
  group: null,
  sort: 'recent',
  counts: {},
  ...over,
})

const lib = [
  mk('a', { title: 'Better Days', artist: 'Sona', album: 'Morning Walk', addedAt: 3, duration: 225 }, 'a.mp3'),
  mk('b', { title: 'Dreamscape', artist: 'Sona', album: 'Blue', addedAt: 1, duration: 252 }, 'b.flac'),
  mk('c', { title: 'on repeat', artist: 'Kira', album: 'Blue', addedAt: 2, duration: 208 }, 'c.m4a'),
  mk('d', { title: 'Zebra 10', artist: 'Kira', album: 'Zoo', addedAt: 4, duration: 60 }, 'd.mp3'),
  mk('e', { title: 'Zebra 2', artist: 'Kira', album: 'Zoo', addedAt: 5, duration: 90 }, 'e.mp3'),
]
const ids = (l: Track[]) => l.map((t) => t.id)

describe('format waktu', () => {
  it('formatDuration: m:ss dan h:mm:ss, nilai tidak valid jadi 0:00', () => {
    expect(formatDuration(225)).toBe('3:45')
    expect(formatDuration(5)).toBe('0:05')
    expect(formatDuration(3725)).toBe('1:02:05')
    expect(formatDuration(NaN)).toBe('0:00')
    expect(formatDuration(-4)).toBe('0:00')
  })
  it('formatTotalDuration: jam dan menit', () => {
    expect(formatTotalDuration(8 * 3600 + 42 * 60)).toBe('8h 42m')
    expect(formatTotalDuration(42 * 60)).toBe('42m')
    expect(formatTotalDuration(0)).toBe('0m')
  })
})

describe('pencarian, filter, dan urutan Library', () => {
  it('pencarian mencocokkan judul, artis, atau album tanpa peduli huruf besar/kecil', () => {
    expect(matchesQuery(lib[0], 'BETTER')).toBe(true)
    expect(matchesQuery(lib[0], 'morning')).toBe(true)
    expect(matchesQuery(lib[2], 'kira')).toBe(true)
    expect(matchesQuery(lib[2], 'tidak ada')).toBe(false)
    expect(ids(visibleTracks(lib, q({ query: 'blue' })))).toEqual(['c', 'b'])
  })

  it('filter Favorites hanya menampilkan lagu favorit', () => {
    expect(ids(visibleTracks(lib, q({ filter: 'favorites', favoriteIds: new Set(['b', 'd']) }))).sort()).toEqual(['b', 'd'])
  })

  it('filter FLAC memakai format yang terdeteksi dari file', () => {
    expect(ids(visibleTracks(lib, q({ filter: 'flac' })))).toEqual(['b'])
  })

  it('urutan: Recently Added, Title A–Z (numerik alami), Artist, Duration, Most Played', () => {
    expect(ids(sortTracks(lib, 'recent'))).toEqual(['e', 'd', 'a', 'c', 'b'])
    expect(ids(sortTracks(lib, 'title'))).toEqual(['a', 'b', 'c', 'e', 'd']) // "Zebra 2" sebelum "Zebra 10"
    expect(ids(sortTracks(lib, 'artist'))).toEqual(['c', 'e', 'd', 'a', 'b'])
    expect(ids(sortTracks(lib, 'duration'))).toEqual(['d', 'e', 'c', 'a', 'b'])
    expect(ids(sortTracks(lib, 'played', { c: 9, a: 2 }))).toEqual(['c', 'a', 'b', 'e', 'd'])
  })

  it('sortTracks tidak mengubah array asli', () => {
    const copy = [...lib]
    sortTracks(lib, 'title')
    expect(lib).toEqual(copy)
  })

  it('kombinasi filter + pencarian + urutan', () => {
    const r = visibleTracks(lib, q({ query: 'sona', filter: 'favorites', favoriteIds: new Set(['a', 'c']), sort: 'title' }))
    expect(ids(r)).toEqual(['a'])
  })
})

describe('grup Album dan Artist', () => {
  it('mengelompokkan menurut album/artis dengan jumlah lagu, terurut nama', () => {
    const albums = groupTracks(lib, 'album')
    expect(albums.map((g) => [g.name, g.count])).toEqual([['Blue', 2], ['Morning Walk', 1], ['Zoo', 2]])
    expect(albums.find((g) => g.name === 'Blue')!.subtitle).toBe('Sona')
    const artists = groupTracks(lib, 'artist')
    expect(artists.map((g) => [g.name, g.count])).toEqual([['Kira', 3], ['Sona', 2]])
  })

  it('pencarian menyaring grup, dan inGroup/grup terpilih menyaring lagu', () => {
    expect(groupTracks(lib, 'album', 'zo').map((g) => g.name)).toEqual(['Zoo'])
    const blue = groupTracks(lib, 'album').find((g) => g.name === 'Blue')!
    expect(ids(visibleTracks(lib, q({ group: { kind: 'album', key: blue.key } }))).sort()).toEqual(['b', 'c'])
    expect(inGroup(lib[0], { kind: 'artist', key: 'sona' })).toBe(true)
  })

  it('album/artis kosong dikelompokkan sebagai "tidak diketahui"', () => {
    const g = groupTracks([mk('x', { album: '', artist: '' })], 'album')
    expect(g[0].name).toBe('Album tidak diketahui')
  })
})

describe('util lain', () => {
  it('tracksByIds mempertahankan urutan ID dan melewati ID yang tidak ada', () => {
    const map = new Map(lib.map((t) => [t.id, t]))
    expect(ids(tracksByIds(['c', 'hantu', 'a'], map))).toEqual(['c', 'a'])
  })

  it('distinctCovers: cover unik maksimal 4, untuk kolase playlist', () => {
    const covers = [new Blob(['1']), new Blob(['2']), new Blob(['3']), new Blob(['4']), new Blob(['5'])]
    const tracks = [...covers, covers[0]].map((c, i) => mk(`t${i}`, { cover: c }))
    expect(distinctCovers(tracks)).toHaveLength(4)
    expect(distinctCovers([mk('x'), mk('y', { cover: covers[0] })])).toEqual([covers[0]])
  })

  it('getAudioFormat: dari ekstensi, lalu MIME; null jika tidak diketahui', () => {
    expect(getAudioFormat(new File(['x'], 'lagu.FLAC'))).toBe('FLAC')
    expect(getAudioFormat(new File(['x'], 'lagu.m4a'))).toBe('M4A')
    expect(getAudioFormat(new Blob(['x'], { type: 'audio/mpeg' }))).toBe('MP3')
    expect(getAudioFormat(new Blob(['x'], { type: 'audio/x-flac' }))).toBe('FLAC')
    expect(getAudioFormat(new Blob(['x']))).toBeNull()
    expect(getAudioFormat(new File(['x'], 'tanpa-ekstensi'))).toBeNull()
  })
})
