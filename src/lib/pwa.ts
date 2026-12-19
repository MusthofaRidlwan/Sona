import { registerSW } from 'virtual:pwa-register'
import { useAppStatus } from './appStatus'

const UPDATE_CHECK_MS = 60 * 60 * 1000

let updateSW: ((reloadPage?: boolean) => Promise<void>) | undefined

/**
 * Daftarkan service worker dengan mode "prompt": versi baru diunduh di latar belakang,
 * tetapi baru dipakai (dan halaman baru di-reload) setelah pengguna menyetujuinya.
 */
export function initPWA() {
  updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      useAppStatus.getState().setUpdateReady(true)
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      // GitHub Pages tidak mengirim push: cek versi baru secara berkala selama app terbuka.
      setInterval(() => {
        if (navigator.onLine) registration.update().catch(() => {})
      }, UPDATE_CHECK_MS)
    },
    onRegisterError(error) {
      console.error('Registrasi service worker gagal:', error)
    },
  })
}

/** Terapkan update yang sudah diunduh. Halaman akan reload, jadi pemutaran berhenti. */
export function applyUpdate() {
  return updateSW?.(true)
}
