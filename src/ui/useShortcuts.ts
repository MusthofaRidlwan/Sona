import { useEffect } from 'react'
import { usePlayer } from '../lib/store'
import { useUi } from '../lib/ui'
import { seekTo, usePlaybackTime } from '../lib/playbackTime'

const isTyping = (el: EventTarget | null) => {
  const t = el as HTMLElement | null
  if (!t) return false
  if (t.tagName === 'TEXTAREA' || t.isContentEditable) return true
  return t.tagName === 'INPUT' && (t as HTMLInputElement).type !== 'range'
}

/** Pintasan keyboard desktop: Space, panah (seek/prev/next), M, L, Q, Esc. */
export function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target)) return
      const ui = useUi.getState()
      const player = usePlayer.getState()

      if (e.key === 'Escape') {
        // Lapisan paling atas ditutup lebih dulu.
        if (ui.dialog) ui.closeDialog()
        else if (ui.lyricsOpen) ui.setLyrics(false)
        else if (ui.queueSheetOpen) ui.setQueueSheet(false)
        else if (ui.nowPlayingOpen) ui.closeNowPlaying()
        return
      }
      if (!player.currentId || e.altKey) return
      const onControl = (e.target as Element | null)?.closest?.('button, a, [role="radio"], [role="switch"]')
      const meta = e.ctrlKey || e.metaKey

      if (e.key === ' ' && !onControl) {
        e.preventDefault()
        player.setPlaying(!player.playing)
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        if ((e.target as HTMLElement | null)?.getAttribute?.('type') === 'range') return // biarkan slider menangani sendiri
        e.preventDefault()
        if (meta) e.key === 'ArrowRight' ? player.next() : player.prev()
        else {
          const { current, duration } = usePlaybackTime.getState()
          const target = current + (e.key === 'ArrowRight' ? 5 : -5)
          seekTo(duration ? Math.min(duration, Math.max(0, target)) : Math.max(0, target))
        }
      } else if (!meta && (e.key === 'm' || e.key === 'M')) {
        ui.muted ? useUi.setState({ muted: false }) : useUi.setState({ muted: true })
      } else if (!meta && (e.key === 'l' || e.key === 'L' || e.key === 'q' || e.key === 'Q')) {
        const tab = e.key.toLowerCase() === 'l' ? 'lyrics' : 'queue'
        const wide = window.matchMedia?.('(min-width: 768px)').matches
        if (!ui.nowPlayingOpen) ui.openNowPlaying(tab)
        if (wide) ui.setNowPlayingTab(tab)
        else if (tab === 'queue') ui.setQueueSheet(!ui.queueSheetOpen)
        else ui.setLyrics(!ui.lyricsOpen)
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}
