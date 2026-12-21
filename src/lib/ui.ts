import { create } from 'zustand'
import { usePlayer } from './store'
import type { LibraryFilter, SortKey, GroupRef } from './libraryView'
import type { PlaylistRecord } from './db'

export type NowPlayingTab = 'queue' | 'lyrics'
export type MenuContext = 'library' | 'playlist' | 'queue' | 'now'

export type Dialog =
  | { type: 'confirm'; title: string; message: string; confirmLabel: string; danger?: boolean; onConfirm: () => void | Promise<void> }
  | { type: 'playlist-form'; playlistId?: string; initialTrackIds?: string[]; onCreated?: (p: PlaylistRecord) => void }
  | { type: 'add-to-playlist'; trackIds: string[] }
  | { type: 'track-menu'; trackId: string; context: MenuContext; playlistId?: string; queuePosition?: number }
  | { type: 'track-info'; trackId: string }

export interface Toast {
  id: number
  message: string
}

interface UiState {
  nowPlayingOpen: boolean
  nowPlayingTab: NowPlayingTab
  /** Mobile: Queue sebagai bottom sheet, Lyrics sebagai layar penuh di atas Now Playing. */
  queueSheetOpen: boolean
  lyricsOpen: boolean
  /** Label sumber pemutaran ("Favorites", nama playlist, ...). */
  source: string | null
  /** Dipakai ikon pencarian di Home: Library akan memfokuskan kolom pencarian. */
  focusSearch: boolean

  libraryFilter: LibraryFilter
  librarySearch: string
  librarySort: SortKey
  libraryGroup: GroupRef | null

  audioBadge: boolean
  volume: number
  muted: boolean

  toast: Toast | null
  dialog: Dialog | null

  openNowPlaying: (tab?: NowPlayingTab) => void
  closeNowPlaying: () => void
  setQueueSheet: (open: boolean) => void
  setLyrics: (open: boolean) => void
  setNowPlayingTab: (tab: NowPlayingTab) => void
  setLibrary: (patch: Partial<Pick<UiState, 'libraryFilter' | 'librarySearch' | 'librarySort' | 'libraryGroup'>>) => void
  showToast: (message: string) => void
  dismissToast: () => void
  openDialog: (d: Dialog) => void
  closeDialog: () => void
}

let toastTimer: ReturnType<typeof setTimeout> | undefined
let toastId = 0

export const useUi = create<UiState>((set) => ({
  nowPlayingOpen: false,
  nowPlayingTab: 'queue',
  queueSheetOpen: false,
  lyricsOpen: false,
  source: null,
  focusSearch: false,

  libraryFilter: 'all',
  librarySearch: '',
  librarySort: 'recent',
  libraryGroup: null,

  audioBadge: false,
  volume: 1,
  muted: false,

  toast: null,
  dialog: null,

  openNowPlaying: (tab) => set((s) => ({ nowPlayingOpen: true, nowPlayingTab: tab ?? s.nowPlayingTab })),
  closeNowPlaying: () => set({ nowPlayingOpen: false, queueSheetOpen: false, lyricsOpen: false }),
  setQueueSheet: (queueSheetOpen) => set({ queueSheetOpen }),
  setLyrics: (lyricsOpen) => set({ lyricsOpen }),
  setNowPlayingTab: (nowPlayingTab) => set({ nowPlayingTab }),
  setLibrary: (patch) => set(patch),
  showToast: (message) => {
    clearTimeout(toastTimer)
    set({ toast: { id: ++toastId, message } })
    toastTimer = setTimeout(() => set({ toast: null }), 3200)
  },
  dismissToast: () => {
    clearTimeout(toastTimer)
    set({ toast: null })
  },
  openDialog: (dialog) => set({ dialog }),
  closeDialog: () => set({ dialog: null }),
}))

/** Putar daftar lagu sebagai antrean baru dan catat sumbernya untuk label "Playing from ...". */
export function playFrom(ids: readonly string[], startId: string, label: string) {
  useUi.setState({ source: label })
  usePlayer.getState().playList(ids, startId)
}
