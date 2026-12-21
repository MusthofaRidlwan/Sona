import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// Terpisah dari vite.config.ts supaya konfigurasi build/deploy tidak tersentuh.
export default defineConfig({
  resolve: {
    alias: { 'virtual:pwa-register': fileURLToPath(new URL('./src/test/pwaStub.ts', import.meta.url)) },
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
})
