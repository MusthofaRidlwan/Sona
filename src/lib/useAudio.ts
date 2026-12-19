import { useEffect, useRef, useState } from 'react'
import { usePlayer } from './store'
import { describeMediaError } from './audioErrors'

/**
 * Menghubungkan state player dengan elemen <audio>,
 * dan mendaftarkan Media Session (kontrol di lock screen / notifikasi).
 */
export function useAudio() {
  const audioRef = useRef<HTMLAudioElement>(null)
  const [time, setTime] = useState({ current: 0, duration: 0 })

  const tracks = usePlayer((s) => s.tracks)
  const currentId = usePlayer((s) => s.currentId)
  const playing = usePlayer((s) => s.playing)
  const repeat = usePlayer((s) => s.repeat)
  const { setPlaying, next, prev, playbackError, markPlayable } = usePlayer.getState()
  const current = tracks.find((t) => t.id === currentId) ?? null
  const hasCurrent = current !== null

  /** Laporkan kegagalan memutar lagu aktif (kode mengikuti MediaError.code). */
  const failPlayback = (code: number) => {
    const { tracks: all, currentId: id } = usePlayer.getState()
    const title = all.find((t) => t.id === id)?.title ?? 'Lagu ini'
    playbackError(describeMediaError(code, title))
  }

  const startPlayback = (audio: HTMLAudioElement) => {
    audio.play().catch((e: unknown) => {
      const name = e instanceof DOMException ? e.name : ''
      if (name === 'AbortError') return // play() dibatalkan karena lagu berganti; bukan kegagalan
      if (name === 'NotSupportedError') return failPlayback(4)
      setPlaying(false) // mis. NotAllowedError: browser menolak autoplay
    })
  }

  // Ganti sumber audio saat lagu berganti.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    const audioUrl = URL.createObjectURL(current.file)
    const coverUrl = current.cover ? URL.createObjectURL(current.cover) : undefined
    audio.src = audioUrl
    if (usePlayer.getState().playing) startPlayback(audio)

    if ('mediaSession' in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: current.title,
        artist: current.artist,
        album: current.album,
        artwork: coverUrl ? [{ src: coverUrl, sizes: '512x512' }] : [],
      })
    }
    return () => {
      URL.revokeObjectURL(audioUrl)
      if (coverUrl) URL.revokeObjectURL(coverUrl)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id])

  // Tidak ada lagu aktif (mis. lagu yang sedang diputar dihapus): hentikan audio dan lepaskan sumbernya.
  useEffect(() => {
    if (hasCurrent) return
    const audio = audioRef.current
    if (!audio) return
    audio.pause()
    if (audio.hasAttribute('src')) {
      audio.removeAttribute('src')
      audio.load()
    }
    setTime((t) => (t.current === 0 && t.duration === 0 ? t : { current: 0, duration: 0 }))
    if ('mediaSession' in navigator) navigator.mediaSession.metadata = null
  }, [hasCurrent])

  // Sinkronkan play/pause.
  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !current) return
    if (playing && audio.paused) startPlayback(audio)
    if (!playing && !audio.paused) audio.pause()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  useEffect(() => {
    if (audioRef.current) audioRef.current.loop = repeat === 'one'
  }, [repeat])

  // Tombol dari lock screen / headset.
  useEffect(() => {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    ms.setActionHandler('play', () => setPlaying(true))
    ms.setActionHandler('pause', () => setPlaying(false))
    ms.setActionHandler('previoustrack', () => prev())
    ms.setActionHandler('nexttrack', () => next())
    ms.setActionHandler('seekto', (d) => {
      if (audioRef.current && d.seekTime != null) audioRef.current.currentTime = d.seekTime
    })
    return () => {
      for (const a of ['play', 'pause', 'previoustrack', 'nexttrack', 'seekto'] as const) ms.setActionHandler(a, null)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = playing ? 'playing' : 'paused'
  }, [playing])

  const bind = {
    ref: audioRef,
    onTimeUpdate: () => {
      const a = audioRef.current
      if (a) setTime({ current: a.currentTime, duration: a.duration || 0 })
    },
    onEnded: () => next(true),
    onPlay: () => setPlaying(true),
    onPlaying: () => markPlayable(),
    onPause: () => {
      // 'pause' juga muncul saat lagu selesai; abaikan supaya tidak berkedip.
      if (!audioRef.current?.ended) setPlaying(false)
    },
    onError: () => {
      const a = audioRef.current
      // Abaikan error tanpa sumber (elemen sudah dikosongkan) dan MEDIA_ERR_ABORTED (kode 1).
      if (!a || !a.error || !a.hasAttribute('src') || a.error.code === 1) return
      failPlayback(a.error.code)
    },
  }

  const seek = (t: number) => {
    if (audioRef.current) audioRef.current.currentTime = t
  }

  return { bind, time, seek, current }
}
