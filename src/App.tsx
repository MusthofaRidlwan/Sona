import { useEffect } from 'react'
import { usePlayer } from './lib/store'
import { refreshStorage } from './lib/appStatus'
import { initPersistence } from './lib/persistence'
import { initUi } from './lib/initUi'
import { AudioEngine } from './ui/AudioEngine'
import { AppShell } from './ui/AppShell'

export default function App() {
  useEffect(() => {
    void usePlayer.getState().load()
    // Minta storage persisten, lalu baca hasil sebenarnya (browser boleh menolak) dan pemakaian storage.
    void refreshStorage(true)
    void initPersistence()
    void initUi()
  }, [])

  return (
    <>
      <AudioEngine />
      <AppShell />
    </>
  )
}
