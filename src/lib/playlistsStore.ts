import { create } from 'zustand'
import {
  addTracksToPlaylist,
  createPlaylist,
  deletePlaylist,
  listPlaylists,
  moveTrackInPlaylist,
  removeTrackFromPlaylist,
  updatePlaylist,
  type AddResult,
} from './playlists'
import type { PlaylistRecord } from './db'

interface PlaylistsState {
  playlists: PlaylistRecord[]
  loaded: boolean
  load: () => Promise<void>
  create: (name: string, description?: string, initialTrackIds?: readonly string[]) => Promise<PlaylistRecord>
  update: (id: string, patch: { name?: string; description?: string }) => Promise<void>
  remove: (id: string) => Promise<void>
  addTracks: (id: string, trackIds: readonly string[]) => Promise<AddResult>
  removeTrack: (id: string, trackId: string) => Promise<void>
  move: (id: string, from: number, to: number) => Promise<void>
}

/** Setiap aksi memakai fungsi CRUD yang sudah ada lalu memuat ulang daftar dari database (sumber kebenaran). */
export const usePlaylists = create<PlaylistsState>((set, get) => {
  const reload = async () => set({ playlists: await listPlaylists(), loaded: true })
  return {
    playlists: [],
    loaded: false,
    load: reload,
    create: async (name, description = '', initialTrackIds = []) => {
      const p = await createPlaylist(name, description)
      if (initialTrackIds.length) await addTracksToPlaylist(p.id, initialTrackIds)
      await reload()
      return get().playlists.find((x) => x.id === p.id) ?? p
    },
    update: async (id, patch) => {
      await updatePlaylist(id, patch)
      await reload()
    },
    remove: async (id) => {
      await deletePlaylist(id)
      await reload()
    },
    addTracks: async (id, trackIds) => {
      const result = await addTracksToPlaylist(id, trackIds)
      await reload()
      return result
    },
    removeTrack: async (id, trackId) => {
      await removeTrackFromPlaylist(id, trackId)
      await reload()
    },
    move: async (id, from, to) => {
      await moveTrackInPlaylist(id, from, to)
      await reload()
    },
  }
})
