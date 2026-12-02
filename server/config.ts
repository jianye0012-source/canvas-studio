import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

/** Where the server keeps its data and finds its bundled files. Electron and the standalone entry fill it in. */
export interface ServerConfig {
  /** user data: database, uploads, outputs, thumbnails, caches */
  dataDir: string
  /** bundled read-only resources: assets/, skills/, models/ */
  resourcesDir: string
  /** the built canvas front end (vite build output); absent in dev, where Vite serves it */
  webDir?: string
  /** 0 picks a free port */
  port: number
  host: string
  version: string
  /** ffmpeg binary path */
  ffmpeg: string
}

export interface Paths {
  data: string
  input: string
  output: string
  temp: string
  thumbs: string
  cache: string
  fonts: string
  logs: string
  db: string
  assets: string
  skills: string
  /** bundled ONNX models (depth estimation) */
  models: string
  /** ai-pose-gallery-zh thumbnails and data shipped with the app */
  gallery: string
}

export function makePaths(cfg: ServerConfig): Paths {
  const data = resolve(cfg.dataDir)
  const p: Paths = {
    data,
    input: join(data, 'input'),
    output: join(data, 'output'),
    temp: join(data, 'temp'),
    thumbs: join(data, 'thumbs'),
    cache: join(data, 'cache'),
    fonts: join(data, 'fonts'),
    logs: join(data, 'logs'),
    db: join(data, 'canvas-studio.db'),
    assets: join(resolve(cfg.resourcesDir), 'assets'),
    skills: join(resolve(cfg.resourcesDir), 'skills'),
    models: join(resolve(cfg.resourcesDir), 'models'),
    gallery: join(resolve(cfg.resourcesDir), 'gallery'),
  }
  for (const dir of [p.data, p.input, p.output, p.temp, p.thumbs, p.cache, p.fonts, p.logs]) mkdirSync(dir, { recursive: true })
  return p
}
