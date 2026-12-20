// Posisi putar saat ini (detik). Sengaja bukan state React/Zustand: berubah ~4x/detik dan hanya
// dibaca sesaat (mis. aksi Previous), jadi tidak boleh memicu render ulang.
let position = 0

export const setPlaybackPosition = (seconds: number) => {
  position = Number.isFinite(seconds) && seconds > 0 ? seconds : 0
}
export const getPlaybackPosition = () => position
