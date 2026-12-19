import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// Di GitHub Pages app tampil di /nama-repo/, jadi base diisi lewat env VITE_BASE
// (sudah diatur otomatis di .github/workflows/deploy.yml). Lokal cukup '/'.
const base = process.env.VITE_BASE ?? '/'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // 'prompt': versi baru tidak dipaksa aktif/reload; pengguna yang memutuskan (lihat src/lib/pwa.ts).
      registerType: 'prompt',
      includeAssets: ['icons/icon.svg'],
      manifest: {
        name: 'Musik-ku',
        short_name: 'Musik-ku',
        description: 'Pemutar musik dari file lokal di perangkatmu.',
        lang: 'id',
        display: 'standalone',
        orientation: 'portrait',
        background_color: '#e6ece8',
        theme_color: '#e6ece8',
        scope: base,
        start_url: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
      },
    }),
  ],
})
