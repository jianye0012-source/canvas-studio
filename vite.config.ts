import react from '@vitejs/plugin-react'
import { readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import type { Plugin, ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'

/** In development Vite serves the canvas and passes API calls to the local server (npm run dev:server). */
const SERVER = process.env.CANVAS_SERVER ?? 'http://127.0.0.1:8189'

const pass = (ws = false): ProxyOptions => ({ target: SERVER, ws, changeOrigin: false })

/** A glob write changes what import.meta.glob resolves without changing the file that holds it, so key the test cache on the tree. */
const globs = (): Plugin => ({
  name: 'canvas-studio-glob-cache',
  configureVitest: ({ defineCacheKeyGenerator }) => {
    const tree = readdirSync(resolve(process.cwd(), 'src'), { recursive: true }).join()
    defineCacheKeyGenerator(({ sourceCode }) => sourceCode.includes('import.meta.glob') && tree)
  },
})

export default defineConfig({
  base: '/',
  plugins: [react(), globs()],
  server: {
    port: 5173,
    proxy: {
      '/api': pass(),
      '/ws': pass(true),
      '/mcp': pass(),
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
