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
      message: 'Pembaruan database tertunda karena aplikasi masih terbuka di tab lain. Tutup tab itu, lalu muat ulang halaman ini.',
    },
  }),
)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
