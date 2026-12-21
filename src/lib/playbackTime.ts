import { create } from 'zustand'

// Posisi/durasi lagu untuk komponen yang menampilkan progres (mini player, seek bar, lirik).
// Dipisah dari useAudio supaya hanya komponen progres yang render ulang 4x/detik, bukan seluruh aplikasi.
export const usePlaybackTime = create<{ current: number; duration: number }>(() => ({ current: 0, duration: 0 }))

let seekHandler: ((seconds: number) => void) | null = null

export function registerSeek(fn: (seconds: number) => void) {
  seekHandler = fn
  return () => {
    if (seekHandler === fn) seekHandler = null
  }
}

export function seekTo(seconds: number) {
  seekHandler?.(Math.max(0, seconds))
}
