import react from '@vitejs/plugin-react'
import type { ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'

/** In development Vite serves the canvas and passes API calls to the local server (npm run dev:server). */
const SERVER = process.env.CANVAS_SERVER ?? 'http://127.0.0.1:8189'

const pass = (ws = false): ProxyOptions => ({ target: SERVER, ws, changeOrigin: false })

export default defineConfig({
  base: '/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': pass(),
      '/ws': pass(true),
      '/mcp': pass(),
      '/character': pass(),
      '/comfyreel/vcam/ws': pass(true),
      '/comfyreel': pass(),
      '/data': pass(),
      '/img': pass(),
      '/thumbs': pass(),
    },
  },
  build: { outDir: 'dist', emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts', 'src/__tests__/**', 'src/locales/**'],
    },
  },
})
