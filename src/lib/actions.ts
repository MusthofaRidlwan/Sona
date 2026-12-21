import { usePlayer } from './store'
import { useQueue } from './queue'
import { useFavorites } from './favoritesStore'
import { playFrom, useUi } from './ui'
import { currentTrackId } from './queueModel'

const toast = (m: string) => useUi.getState().showToast(m)

/** Putar sebagai lagu berikutnya. Jika belum ada yang diputar, langsung putar lagunya. */
export function playNext(trackId: string) {
  if (usePlayer.getState().currentId == null) {
    playFrom([trackId], trackId, 'Library')
    return
  }
  useQueue.getState().enqueue([trackId], 'next')
  toast('Will play next')
}

export function addToQueue(trackId: string) {
  useQueue.getState().enqueue([trackId])
  toast('Added to queue')
}

export async function toggleFavorite(trackId: string) {
  const error = await useFavorites.getState().toggle(trackId)
  if (error) toast(`Couldn't update favorite: ${error}`)
}

export function removeTrackFromLibrary(trackId: string) {
  const track = usePlayer.getState().tracks.find((t) => t.id === trackId)
  useUi.getState().openDialog({
    type: 'confirm',
    title: 'Remove from library?',
    message: `"${track?.title ?? 'This track'}" will be deleted from this device, along with its favorite and playlist entries.`,
    confirmLabel: 'Remove',
    danger: true,
    onConfirm: async () => {
      await usePlayer.getState().remove(trackId)
      toast('Removed from library')
    },
  })
}

/** Kosongkan "Next in Queue" tetapi biarkan lagu yang sedang diputar. */
export function clearUpcoming() {
  const q = useQueue.getState()
  const now = currentTrackId(q)
  if (now) q.setQueue([now], 0)
  else q.clear()
}

export function moveQueueItem(position: number, delta: -1 | 1) {
  const q = useQueue.getState()
  q.move(position, position + delta)
}
