import { existsSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { startServer } from './index'

/** Runs the server without Electron: `npm run dev:server` in development, `npm run serve` after a build. */
const here = dirname(fileURLToPath(import.meta.url))
const root = [resolve(here, '..'), resolve(here, '../..')].find((d) => existsSync(join(d, 'package.json'))) ?? process.cwd()
const ffmpegPath = async () => {
  try { return (await import('ffmpeg-static')).default as unknown as string } catch { return 'ffmpeg' }
}

const port = Number(process.env.PORT ?? 8189)
const web = join(root, 'dist')
const character = join(root, 'dist', 'character')
const server = await startServer({
  dataDir: process.env.CANVAS_DATA ?? join(root, '.data'),
  resourcesDir: root,
  webDir: existsSync(join(web, 'index.html')) ? web : undefined,
  characterDir: existsSync(join(character, 'index.html')) ? character : undefined,
  port,
  host: process.env.HOST ?? '127.0.0.1',
  version: process.env.npm_package_version ?? 'dev',
  ffmpeg: (await ffmpegPath()) || 'ffmpeg',
})

const stop = async () => {
  await server.close()
  process.exit(0)
}
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
