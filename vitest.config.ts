import { defineConfig } from 'vitest/config'

// Terpisah dari vite.config.ts supaya konfigurasi build/deploy tidak tersentuh.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
})
