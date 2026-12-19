import { usePlayer } from './store'
import { useQueue } from './queue'
import { useSettings } from './settings'

let started = false

/**
 * Menghubungkan penyimpanan Phase 2 ke state yang sudah ada tanpa mengubah store/audio engine:
 *  - pengaturan shuffle & repeat dipulihkan saat start dan disimpan saat berubah;
 *  - antrean dipulihkan dan dibersihkan dari lagu yang sudah dihapus dari library.
 * Aman dipanggil berulang (mis. StrictMode); hanya berjalan sekali.
 */
export async function initPersistence() {
  if (started) return
  started = true

  try {
    await useSettings.getState().load()
    const { shuffle, repeat } = useSettings.getState().settings.playback
    usePlayer.setState({ shuffle, repeat })
  } catch (e) {
    console.warn('Pengaturan gagal dimuat; memakai nilai bawaan.', e)
  }
  // Berlangganan SETELAH nilai awal diterapkan agar pemulihan tidak tertulis ulang.
  usePlayer.subscribe((s, prev) => {
    if (s.shuffle === prev.shuffle && s.repeat === prev.repeat) return
    useSettings
      .getState()
      .update({ playback: { shuffle: s.shuffle, repeat: s.repeat } })
      .catch((e) => console.warn('Pengaturan playback gagal disimpan.', e))
  })

  try {
    await useQueue.getState().load()
  } catch (e) {
    console.warn('Antrean gagal dimuat; mulai dari antrean kosong.', e)
  }
  // Library yang baru selesai dimuat memakai array baru; array awal ([]) berarti "belum dimuat",
  // jadi antrean tidak dikosongkan oleh state awal yang belum terisi.
  const initialTracks = usePlayer.getState().tracks
  const sync = (tracks: typeof initialTracks) => {
    if (tracks === initialTracks) return
    useQueue.getState().sanitize(new Set(tracks.map((t) => t.id)))
  }
  sync(usePlayer.getState().tracks)
  usePlayer.subscribe((s, prev) => {
    if (s.tracks !== prev.tracks) sync(s.tracks)
  })
}
