import { useEffect } from 'react'
import { useAudio } from '../lib/useAudio'
import { registerSeek, usePlaybackTime } from '../lib/playbackTime'
import { useUi } from '../lib/ui'

/**
 * Pemilik elemen <audio> dan hook Playback Engine (useAudio). Dibuat sebagai komponen daun supaya
 * pembaruan waktu 4x/detik tidak merender ulang seluruh aplikasi; posisi dibagikan lewat usePlaybackTime.
 */
export function AudioEngine() {
  const { bind, time, seek } = useAudio()
  const volume = useUi((s) => s.volume)
  const muted = useUi((s) => s.muted)

  useEffect(() => {
    usePlaybackTime.setState({ current: time.current, duration: time.duration })
  }, [time])
  useEffect(() => registerSeek(seek))
  // Volume/mute hanya mengatur elemen audio; mesin pemutaran (useAudio) tidak diubah.
  useEffect(() => {
    const el = bind.ref.current
    if (el) {
      el.volume = volume
      el.muted = muted
    }
  }, [volume, muted, bind.ref])

  return <audio {...bind} preload="metadata" />
}
