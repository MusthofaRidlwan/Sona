import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initPWA } from './lib/pwa'
import { onDbBlocked } from './lib/db'
import { usePlayer } from './lib/store'
import App from './App'
import './styles.css'

initPWA()

// Upgrade database tertahan oleh tab lain yang masih memakai versi lama. Data aman; cukup tutup tab lain.
onDbBlocked(() =>
  usePlayer.setState({
    notice: {
      kind: 'warning',
      message: 'A database update is waiting because Sona is still open in another tab. Close that tab, then reload this page.',
    },
  }),
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
