import { create } from 'zustand'
import { addFavorite, getFavoriteIds, removeFavorite } from './favorites'

interface FavoritesState {
  /** ID favorit, terbaru difavoritkan di depan. */
  ids: string[]
  set: ReadonlySet<string>
  loaded: boolean
  load: () => Promise<void>
  /** Balik status favorit. Mengembalikan pesan error jika gagal, selain itu null. */
  toggle: (id: string) => Promise<string | null>
}

const build = (ids: string[]) => ({ ids, set: new Set(ids) as ReadonlySet<string> })

export const useFavorites = create<FavoritesState>((set, get) => ({
  ids: [],
  set: new Set(),
  loaded: false,
  load: async () => {
    set({ ...build(await getFavoriteIds()), loaded: true })
  },
  toggle: async (id) => {
    const was = get().set.has(id)
    // Optimistis: UI langsung berubah, dikembalikan jika database menolak.
    set(build(was ? get().ids.filter((x) => x !== id) : [id, ...get().ids]))
    try {
      if (was) await removeFavorite(id)
      else await addFavorite(id)
      return null
    } catch (e) {
      set(build(was ? [id, ...get().ids.filter((x) => x !== id)] : get().ids.filter((x) => x !== id)))
      return e instanceof Error ? e.message : String(e)
    }
  },
}))
