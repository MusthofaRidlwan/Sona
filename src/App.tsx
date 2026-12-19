import { useEffect } from 'react'
import { usePlayer } from './lib/store'
import { useAudio } from './lib/useAudio'
import { Library } from './components/Library'
import { NowPlaying } from './components/NowPlaying'
import { AddSongs } from './components/AddSongs'
import { Notices } from './components/Notices'
import { refreshStorage } from './lib/appStatus'
import { initPersistence } from './lib/persistence'

export default function App() {
  const load = usePlayer((s) => s.load)
  const count = usePlayer((s) => s.tracks.length)
  const { bind, time, seek, current } = useAudio()

  useEffect(() => {
    load()
    // Minta storage persisten, lalu baca hasil sebenarnya (browser boleh menolak) dan pemakaian storage.
    void refreshStorage(true)
    void initPersistence()
  }, [load])

  return (
    <div className="app">
      <header className="top">
        <h1>Musik-ku</h1>
        {count > 0 && <AddSongs />}
      </header>
      <Notices />
      <main>
        <Library />
      </main>
      <NowPlaying time={time} seek={seek} current={current} />
      <audio {...bind} preload="metadata" />
    </div>
  )
}
