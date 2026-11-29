import react from '@vitejs/plugin-react'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import type { Plugin, ProxyOptions } from 'vite'
import { defineConfig } from 'vitest/config'

const COMFY = process.env.COMFY_URL ?? 'http://127.0.0.1:8188'
const ASSETS: Record<string, Record<string, string>> = {
  scene3d: { '.glb': 'application/octet-stream', '.json': 'application/octet-stream' },
  fonts: { '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.json': 'application/json' },
}

const comfy = (ws = false): ProxyOptions => ({
  target: COMFY,
  ws,
  configure: (proxy) => {
    proxy.on('proxyReq', (req) => req.removeHeader('origin'))
    // the dev proxy stalls large deflated frames (latent previews): ask ComfyUI for plain frames
    proxy.on('proxyReqWs', (req) => req.removeHeader('sec-websocket-extensions'))
  },
})

const assets = (): Plugin => ({
  name: 'comfyreel-assets',
  configureServer: (server) => {
    for (const [folder, types] of Object.entries(ASSETS)) {
      const root = resolve(import.meta.dirname, 'assets', folder)
      server.middlewares.use(`/comfyreel/${folder}`, (req, res) => {
        const file = resolve(root, `.${decodeURIComponent((req.url ?? '').split('?')[0])}`)
        const type = types[extname(file)]
        if (!file.startsWith(root + sep) || !type || !existsSync(file) || !statSync(file).isFile()) {
          res.statusCode = 404
          return res.end()
        }
        res.setHeader('Content-Type', type)
        createReadStream(file).pipe(res)
      })
    }
  },
})

export default defineConfig({
  base: '/comfyreel/',
  plugins: [react(), assets()],
  server: {
    proxy: {
      '/api': comfy(),
      '/ws': comfy(true),
      '/comfyreel/vcam': comfy(true),
      '^/comfyreel/(workflows|model-paths|model-dir|bot|mcp|mcp_command_result|settings|thumb|builtin-voices|builtin-characters|font-library)(/|\\?|$)': comfy(),
    },
  },
  build: { outDir: 'dist', emptyOutDir: true },
  test: {
    environment: 'happy-dom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['src/__tests__/setup.ts'],
    coverage: {
      provider: 'v8',
      reporter: ['text-summary', 'html'],
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.d.ts', 'src/__tests__/**', 'src/locales/**'],
      thresholds: { statements: 50, branches: 43, functions: 45, lines: 55 },
    },
  },
})
