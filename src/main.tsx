import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { initPWA } from './lib/pwa'
import App from './App'
import './styles.css'

initPWA()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
