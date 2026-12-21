import { useEffect, useMemo, useRef, useState } from 'react'
import type { Track } from '../lib/db'
import { usePlayer } from '../lib/store'

export function useTrackMap(): ReadonlyMap<string, Track> {
  const tracks = usePlayer((s) => s.tracks)
  return useMemo(() => new Map(tracks.map((t) => [t.id, t])), [tracks])
}

export function useCurrentTrack(): Track | null {
  const id = usePlayer((s) => s.currentId)
  const map = useTrackMap()
  return id ? (map.get(id) ?? null) : null
}

/** true setelah elemen pernah terlihat di layar (untuk memuat gambar secara malas). */
export function useSeen<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    if (seen) return
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === 'undefined') return setSeen(true)
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true)
          io.disconnect()
        }
      },
      { rootMargin: '240px' },
    )
    io.observe(el)
    return () => io.disconnect()
  }, [seen])
  return [ref, seen]
}

interface SwipeOptions {
  onLeft?: () => void
  onRight?: () => void
  onDown?: () => void
  /** Bagian dari lebar elemen yang harus digeser agar dihitung swipe horizontal. */
  ratio?: number
}

/** Gestur geser horizontal/vertikal berbasis pointer events. wasGesture() dipakai untuk mengabaikan klik setelah geser. */
export function useSwipe({ onLeft, onRight, onDown, ratio = 0.35 }: SwipeOptions) {
  const start = useRef<{ x: number; y: number; w: number } | null>(null)
  const moved = useRef(false)
  return {
    wasGesture: () => moved.current,
    handlers: {
      onPointerDown: (e: React.PointerEvent<HTMLElement>) => {
        start.current = { x: e.clientX, y: e.clientY, w: e.currentTarget.getBoundingClientRect().width || 1 }
        moved.current = false
      },
      onPointerMove: (e: React.PointerEvent<HTMLElement>) => {
        const s = start.current
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 10) moved.current = true
      },
      onPointerUp: (e: React.PointerEvent<HTMLElement>) => {
        const s = start.current
        start.current = null
        if (!s) return
        const dx = e.clientX - s.x
        const dy = e.clientY - s.y
        if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) >= s.w * ratio) {
          moved.current = true
          if (dx < 0) onLeft?.()
          else onRight?.()
        } else if (dy > 90 && dy > Math.abs(dx) * 1.5) {
          moved.current = true
          onDown?.()
        }
      },
      onPointerCancel: () => {
        start.current = null
      },
    },
  }
}
