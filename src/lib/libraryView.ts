import type { Track } from './db'
import { getAudioFormat } from './audioFormat'

export type LibraryFilter = 'all' | 'favorites' | 'albums' | 'artists' | 'flac'
export type SortKey = 'recent' | 'title' | 'artist' | 'duration' | 'played'

export const isSortKey = (v: unknown): v is SortKey =>
  v === 'recent' || v === 'title' || v === 'artist' || v === 'duration' || v === 'played'

export const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'recent', label: 'Recently Added' },
  { key: 'title', label: 'Title A–Z' },
  { key: 'artist', label: 'Artist' },
  { key: 'duration', label: 'Duration' },
  { key: 'played', label: 'Most Played' },
]

export interface GroupRef {
  kind: 'album' | 'artist'
  key: string
}

export interface TrackGroup {
  key: string
  name: string
  /** Album: nama artis; Artist: kosong. */
  subtitle: string
  count: number
  /** Lagu pertama yang punya cover (untuk artwork grup). */
  coverTrack: Track | null
}

const UNKNOWN_ALBUM = 'Album tidak diketahui'
const UNKNOWN_ARTIST = 'Artis tidak diketahui'
const collator = new Intl.Collator('id', { sensitivity: 'base', numeric: true })

const norm = (s: string) => s.trim().toLowerCase()

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00'
  const total = Math.round(seconds)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}

/** "8h 42m", "42m", atau "0m". */
export function formatTotalDuration(seconds: number): string {
  const minutes = Math.round(Math.max(0, seconds) / 60)
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export const totalDuration = (tracks: readonly Track[]) => tracks.reduce((sum, t) => sum + (t.duration || 0), 0)

export function matchesQuery(t: Track, query: string): boolean {
  const q = norm(query)
  if (!q) return true
  return [t.title, t.artist, t.album].some((field) => norm(field).includes(q))
}

export function sortTracks(tracks: readonly Track[], sort: SortKey, counts: Readonly<Record<string, number>> = {}): Track[] {
  const list = [...tracks]
  const byTitle = (a: Track, b: Track) => collator.compare(a.title, b.title)
  switch (sort) {
    case 'title':
      return list.sort(byTitle)
    case 'artist':
      return list.sort((a, b) => collator.compare(a.artist, b.artist) || byTitle(a, b))
    case 'duration':
      return list.sort((a, b) => a.duration - b.duration || byTitle(a, b))
    case 'played':
      return list.sort((a, b) => (counts[b.id] ?? 0) - (counts[a.id] ?? 0) || byTitle(a, b))
    default:
      return list.sort((a, b) => b.addedAt - a.addedAt || byTitle(a, b))
  }
}

export interface ViewQuery {
  query: string
  filter: LibraryFilter
  favoriteIds: ReadonlySet<string>
  group: GroupRef | null
  sort: SortKey
  counts: Readonly<Record<string, number>>
}

export const albumKey = (t: Track) => norm(t.album) || norm(UNKNOWN_ALBUM)
export const artistKey = (t: Track) => norm(t.artist) || norm(UNKNOWN_ARTIST)

export function inGroup(t: Track, group: GroupRef): boolean {
  return group.kind === 'album' ? albumKey(t) === group.key : artistKey(t) === group.key
}

/** Lagu yang tampil di daftar Library. Filter Albums/Artists tanpa grup terpilih ditangani lewat groupTracks(). */
export function visibleTracks(tracks: readonly Track[], v: ViewQuery): Track[] {
  let list = tracks.filter((t) => matchesQuery(t, v.query))
  if (v.filter === 'favorites') list = list.filter((t) => v.favoriteIds.has(t.id))
  if (v.filter === 'flac') list = list.filter((t) => getAudioFormat(t.file) === 'FLAC')
  if (v.group) list = list.filter((t) => inGroup(t, v.group!))
  return sortTracks(list, v.sort, v.counts)
}

/** Kelompokkan lagu menurut album atau artis (urut nama). */
export function groupTracks(tracks: readonly Track[], kind: 'album' | 'artist', query = ''): TrackGroup[] {
  const map = new Map<string, TrackGroup>()
  for (const t of tracks) {
    const key = kind === 'album' ? albumKey(t) : artistKey(t)
    const g = map.get(key)
    if (g) {
      g.count++
      if (!g.coverTrack && t.cover) g.coverTrack = t
    } else {
      map.set(key, {
        key,
        name: kind === 'album' ? t.album || UNKNOWN_ALBUM : t.artist || UNKNOWN_ARTIST,
        subtitle: kind === 'album' ? t.artist : '',
        count: 1,
        coverTrack: t.cover ? t : null,
      })
    }
  }
  const q = norm(query)
  return [...map.values()]
    .filter((g) => !q || norm(g.name).includes(q) || norm(g.subtitle).includes(q))
    .sort((a, b) => collator.compare(a.name, b.name))
}

/** Daftar track dari ID menurut urutan ID; ID yang tidak ada di library dilewati. */
export function tracksByIds(ids: readonly string[], map: ReadonlyMap<string, Track>): Track[] {
  const out: Track[] = []
  for (const id of ids) {
    const t = map.get(id)
    if (t) out.push(t)
  }
  return out
}

/** Cover unik (paling banyak 4) dari daftar lagu, untuk kolase playlist. */
export function distinctCovers(tracks: readonly Track[], max = 4): Blob[] {
  const seen = new Set<Blob>()
  for (const t of tracks) {
    if (t.cover && !seen.has(t.cover)) seen.add(t.cover)
    if (seen.size >= max) break
  }
  return [...seen]
}
