import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join } from 'node:path'
import type { Hono } from 'hono'

import type { Ctx } from '../context'
import { inside, serveFile, viewPath, isVideo, type FileRef } from '../files'
import { badRequest, errorText, notFound } from '../http'
import { imageSize, makeThumb, mediaInfo } from '../media'
import { newId } from '../db'

const SCENE3D_TYPES = ['.glb', '.json']
const STAGED = 'canvas-studio/builtin'
const THUMB_SIZES = [256, 512, 1024]
const SKIP_FACTOR = 1.25

function asset(root: string, types: string[], name: string, req?: Request) {
  const path = inside(root, name)
  if (!path || !types.includes(extname(path).toLowerCase()) || !existsSync(path) || !statSync(path).isFile()) throw notFound()
  return serveFile(path, { 'Cache-Control': 'max-age=86400' }, req)
}

function manifest(root: string): any[] {
  const p = join(root, 'manifest.json')
  return existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : []
}

interface FontRow { family: string; zh?: string; file: string; weight?: string; license?: string; url: string; license_url: string; zip_entry?: string }

/** Bundled 3D models, voices, characters, open-licence fonts, thumbnails and media facts. */
export function assetRoutes(app: Hono, ctx: Ctx) {
  const A = ctx.paths.assets
  const stage = (source: string, name: string): FileRef => {
    const dir = join(ctx.paths.input, STAGED)
    const target = join(dir, name)
    if (!existsSync(target) || statSync(target).size !== statSync(source).size) {
      mkdirSync(dir, { recursive: true })
      copyFileSync(source, target)
    }
    return { filename: name, subfolder: STAGED, type: 'input' }
  }

  app.get('/comfyreel/scene3d/:path{.+}', (c) => asset(join(A, 'scene3d'), SCENE3D_TYPES, c.req.param('path'), c.req.raw))
  app.get('/comfyreel/builtin-voices/:path{.+}', (c) => asset(join(A, 'voices'), ['.mp3'], c.req.param('path'), c.req.raw))
  app.get('/comfyreel/builtin-voices', (c) => {
    const root = join(A, 'voices')
    const rows = manifest(root).map((r) => ({ ...r, ref: stage(join(root, 'designed', r.file), `voice-${r.file}`) }))
    return c.json({ voices: rows })
  })
  app.get('/comfyreel/builtin-characters', (c) => {
    const root = join(A, 'characters')
    const rows = manifest(root).map((r) => ({
      ...r, refs: Object.fromEntries(Object.entries(r.files as Record<string, string>).map(([kind, file]) => [kind, stage(join(root, r.id, file), `character-${r.id}-${file}`)])),
    }))
    return c.json({ characters: rows })
  })

  // fonts: downloaded into the data folder the first time the list is asked for
  const fontsDir = ctx.paths.fonts
  const catalog = (): FontRow[] => JSON.parse(readFileSync(join(A, 'fonts.json'), 'utf8'))
  const ready = (f: FontRow) => existsSync(join(fontsDir, f.file))
  const row = (f: FontRow) => ({ family: f.family, zh: f.zh, file: f.file, weight: f.weight, license: f.license })
  const downloads = { running: null as Promise<void> | null, error: null as string | null }
  const writeAtomic = (path: string, data: Buffer | Uint8Array) => {
    mkdirSync(join(path, '..'), { recursive: true })
    const tmp = `${path}.${newId(4)}.tmp`
    writeFileSync(tmp, data)
    renameSync(tmp, path)
  }
  const fetchBytes = async (url: string) => {
    const res = await fetch(url)
    if (!res.ok) throw new Error(`${res.status} ${url}`)
    return Buffer.from(await res.arrayBuffer())
  }
  const downloadMissing = async () => {
    const errors: string[] = []
    const todo = catalog().filter((f) => !ready(f))
    const one = async (f: FontRow) => {
      try {
        writeAtomic(join(fontsDir, 'licenses', `${basename(f.file, extname(f.file))}.txt`), await fetchBytes(f.license_url))
        let data: Buffer = await fetchBytes(f.url)
        if (f.zip_entry) data = await unzipEntry(data, f.zip_entry)
        writeAtomic(join(fontsDir, f.file), data)
      } catch (e) {
        errors.push(`${f.family}: ${errorText(e)}`)
      }
    }
    for (let i = 0; i < todo.length; i += 4) await Promise.all(todo.slice(i, i + 4).map(one))
    downloads.error = errors[0] ?? null
  }
  const start = (retry = false) => {
    if (downloads.running || (downloads.error && !retry)) return
    downloads.error = null
    downloads.running = downloadMissing().finally(() => { downloads.running = null })
  }
  const library = () => {
    const fonts = catalog()
    const rows = fonts.filter(ready).map(row)
    if (rows.length < fonts.length) start()
    return { fonts: rows, ready: rows.length, total: fonts.length, downloading: !!downloads.running, error: downloads.error }
  }
  app.get('/comfyreel/font-library', (c) => c.json(library()))
  app.post('/comfyreel/font-library/download', (c) => {
    start(true)
    return c.json(library())
  })
  app.get('/comfyreel/fonts/:path{.+}', (c) => asset(fontsDir, ['.ttf', '.otf', '.woff2', '.json'], c.req.param('path'), c.req.raw))

  // thumbnails
  const sizeFor = (max: number) => THUMB_SIZES.find((s) => max <= s) ?? THUMB_SIZES[THUMB_SIZES.length - 1]
  app.get('/comfyreel/thumb/size', async (c) => {
    try {
      const src = viewPath(ctx, c.req.query('url') ?? '')
      if (isVideo(src)) {
        const info = await mediaInfo(src)
        return c.json({ width: info.width, height: info.height })
      }
      const [width, height] = await imageSize(src)
      return c.json({ width, height })
    } catch {
      throw notFound()
    }
  })
  app.get('/comfyreel/thumb', async (c) => {
    let src: string
    try { src = viewPath(ctx, c.req.query('url') ?? '') } catch { throw notFound() }
    const max = Number(c.req.query('max') ?? 256) || 256
    if (src.toLowerCase().endsWith('.svg')) return serveFile(src, { 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'" })
    const size = sizeFor(max)
    const st = statSync(src)
    if (!isVideo(src) && !src.toLowerCase().endsWith('.gif')) {
      const dims = await imageSize(src).catch(() => null)
      if (dims && Math.max(...dims) <= size * SKIP_FACTOR) return serveFile(src, { 'Cache-Control': 'no-cache' })
    }
    const key = createHash('sha1').update(`${src}|${st.size}|${st.mtimeMs}|${size}|still`).digest('hex')
    const dest = join(ctx.paths.thumbs, `${key}.webp`)
    if (!existsSync(dest)) {
      try {
        const tmp = `${dest}.${newId(4)}.tmp`
        await makeThumb(src, tmp, size)
        renameSync(tmp, dest)
      } catch {
        return serveFile(src, { 'Cache-Control': 'no-cache' })
      }
    }
    return serveFile(dest, { 'Cache-Control': 'no-cache', 'Content-Type': 'image/webp' })
  })

  app.get('/comfyreel/media-info', async (c) => {
    try {
      return c.json(await mediaInfo(viewPath(ctx, c.req.query('url') ?? '')))
    } catch (e) {
      throw badRequest(errorText(e))
    }
  })

  // speech support for the old local Kokoro voices: always off now, voices come from the configured speech model
  app.get('/comfyreel/speech-support', (c) => c.json({ kokoro: { zh: false, ja: false } }))
}

/** Pulls one file out of a zip archive (stored or deflated entries). */
async function unzipEntry(zip: Buffer, entry: string): Promise<Buffer> {
  const { inflateRawSync } = await import('node:zlib')
  let eocd = zip.length - 22
  while (eocd >= 0 && zip.readUInt32LE(eocd) !== 0x06054b50) eocd--
  if (eocd < 0) throw new Error('not a zip file')
  const count = zip.readUInt16LE(eocd + 10)
  let p = zip.readUInt32LE(eocd + 16)
  for (let i = 0; i < count; i++) {
    const method = zip.readUInt16LE(p + 10)
    const size = zip.readUInt32LE(p + 20)
    const nameLen = zip.readUInt16LE(p + 28)
    const extraLen = zip.readUInt16LE(p + 30)
    const commentLen = zip.readUInt16LE(p + 32)
    const local = zip.readUInt32LE(p + 42)
    const name = zip.toString('utf8', p + 46, p + 46 + nameLen)
    if (name === entry || name.endsWith(`/${entry}`)) {
      const lNameLen = zip.readUInt16LE(local + 26)
      const lExtraLen = zip.readUInt16LE(local + 28)
      const start = local + 30 + lNameLen + lExtraLen
      const data = zip.subarray(start, start + size)
      return method === 0 ? Buffer.from(data) : inflateRawSync(data)
    }
    p += 46 + nameLen + extraLen + commentLen
  }
  throw new Error(`${entry} not found in zip`)
}
