import path from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import { tanstackRouter } from '@tanstack/router-plugin/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

/** 角色造型 is served by the Canvas Studio server at /character/; its gallery data and pictures at /data, /img and /thumbs. */
const SERVER = process.env.CANVAS_SERVER ?? 'http://127.0.0.1:8189'

export default defineConfig({
  base: '/character/',
  publicDir: false,
  plugins: [tanstackRouter({ target: 'react', autoCodeSplitting: true }), react(), tailwindcss()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  build: { outDir: '../dist/character', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  server: {
    port: 5174,
    proxy: Object.fromEntries(['/api', '/data', '/img', '/thumbs', '/comfyreel'].map((p) => [p, { target: SERVER }])),
  },
})
