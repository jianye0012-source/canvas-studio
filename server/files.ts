import { createReadStream, existsSync, mkdirSync, readdirSync, statSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import type { Hono } from 'hono'

import type { Ctx } from './context'
import { HttpError, badRequest, notFound } from './http'
import { newId } from './db'
import { galleryFile, galleryLocal, galleryRel } from './galleryFiles'
import { safeProject } from './guard'

export interface FileRef { filename: string; subfolder: string; type: string }

export const MIME: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml',
  '.avif': 'image/avif', '.bmp': 'image/bmp',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mkv': 'video/x-matroska',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.flac': 'audio/flac', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.opus': 'audio/opus',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8', '.srt': 'text/plain; charset=utf-8',
  '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff2': 'font/woff2', '.pdf': 'application/pdf',
  '.xml': 'application/xml', '.zip': 'application/zip', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.csv': 'text/csv; charset=utf-8',
}

export const mimeOf = (path: string) => MIME[extname(path).toLowerCase()] ?? 'application/octet-stream'

export const VIDEO_EXT = ['.mp4', '.webm', '.mov', '.mkv']
export const AUDIO_EXT = ['.mp3', '.wav', '.flac', '.ogg', '.m4a', '.aac', '.opus']
export const isVideo = (p: string) => VIDEO_EXT.includes(extname(p).toLowerCase())
export const isAudio = (p: string) => AUDIO_EXT.includes(extname(p).toLowerCase())

/** The folder each ComfyUI-style file type lives in. */
export function typeRoot(ctx: Ctx, type: string): string | null {
  if (type === 'input') return ctx.paths.input
  if (type === 'output') return ctx.paths.output
  if (type === 'temp') return ctx.paths.temp
  return null
}

/** A path inside root, or null when the name would leave it. */
export function inside(root: string, ...parts: string[]): string | null {
  const full = resolve(root, ...parts)
  return full === root || full.startsWith(root + sep) ? full : null
}

export function refPath(ctx: Ctx, ref: FileRef): string | null {
  const root = typeRoot(ctx, ref.type || 'output')
  if (!root || !ref.filename) return null
  return inside(root, ref.subfolder || '', ref.filename)
}

export const viewUrl = (ref: FileRef) => `/api/view?${new URLSearchParams({ filename: ref.filename, subfolder: ref.subfolder, type: ref.type })}`

/**
 * A project's workspace folder, or a file inside it. The project name is checked and the result must
 * stay under the workspace root, so `?project=..` cannot reach the rest of the disk.
 */
export function workspacePath(ctx: Ctx, project: string, ...rest: string[]): string | null {
  const name = safeProject(project)
  if (!name) return null
  const root = inside(ctx.paths.data, 'workspace', name)
  if (!root) return null
  return rest.length ? inside(root, ...rest) : root
}

/** The local file behind a /api/view URL (absolute or relative); throws when it is not one or is missing. */
export function viewPath(ctx: Ctx, url: string): string {
  let q: URLSearchParams
  try { q = new URL(url, 'http://local').searchParams } catch { throw new Error(`not a file URL: ${url}`) }
  const path = refPath(ctx, { filename: q.get('filename') ?? '', subfolder: q.get('subfolder') ?? '', type: q.get('type') || 'output' })
  if (!path || !existsSync(path) || !statSync(path).isFile()) throw new Error(`file not found: ${url}`)
  return path
}

/** How long a remote media file may take, and how large it may be before it is refused. */
export const MEDIA_TIMEOUT_MS = 120_000
export const MEDIA_MAX_BYTES = 512 * 1024 * 1024

async function bodyOf(res: Response, maxBytes: number): Promise<Buffer> {
  const reader = res.body?.getReader()
  if (!reader) return Buffer.from(await res.arrayBuffer())
  const chunks: Buffer[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > maxBytes) {
      await reader.cancel().catch(() => {})
      throw new Error(`the file is larger than ${Math.round(maxBytes / 1048576)} MB`)
    }
    chunks.push(Buffer.from(value))
  }
  return Buffer.concat(chunks)
}

/**
 * Reads what a media reference points to: a /api/view URL, a data: URL, an http(s) URL, a builtin asset or 参考图库 path.
 * Remote files get a deadline and a size cap: without them an unresponsive host blocks a task (and its lane) for good.
 */
export async function readMedia(ctx: Ctx, src: string, opts: { signal?: AbortSignal; timeoutMs?: number; maxBytes?: number } = {}): Promise<{ data: Buffer; mime: string; name: string }> {
  if (src.startsWith('data:')) {
    const m = /^data:([^;,]+)?(;base64)?,(.*)$/s.exec(src)
    if (!m) throw new Error('bad data URL')
    const data = m[2] ? Buffer.from(m[3], 'base64') : Buffer.from(decodeURIComponent(m[3]))
    return { data, mime: m[1] || 'application/octet-stream', name: 'inline' }
  }
  if (/^https?:\/\//.test(src) && !isLocalUrl(ctx, src)) {
    const timeout = AbortSignal.timeout(opts.timeoutMs ?? MEDIA_TIMEOUT_MS)
    const signal = opts.signal ? AbortSignal.any([opts.signal, timeout]) : timeout
    const res = await fetch(src, { signal }).catch((e) => {
      if (opts.signal?.aborted) throw new Error('已取消')
      throw new Error(`download failed: ${src} (${e instanceof Error ? e.message : String(e)})`)
    })
    if (!res.ok) throw new Error(`download failed ${res.status}: ${src}`)
    const data = await bodyOf(res, opts.maxBytes ?? MEDIA_MAX_BYTES).catch((e) => {
      if (opts.signal?.aborted) throw new Error('已取消')
      throw e
    })
    return { data, mime: res.headers.get('content-type') || 'application/octet-stream', name: basename(new URL(src).pathname) }
  }
  const rel = galleryRel(src)
  const path = rel ? await galleryFile(ctx, rel) : localPathOf(ctx, src)
  return { data: await readFile(path), mime: mimeOf(path), name: basename(path) }
}

function isLocalUrl(ctx: Ctx, src: string) {
  try { return new URL(src).origin === new URL(ctx.origin()).origin } catch { return false }
}

/** The file on disk behind a view URL or a bundled asset URL. */
export function localPathOf(ctx: Ctx, src: string): string {
  const u = new URL(src, 'http://local')
  if (u.pathname.endsWith('/view')) return viewPath(ctx, src)
  const rel = galleryRel(src)
  const gallery = rel ? galleryLocal(ctx, rel) : null
  if (gallery) return gallery
  const builtin = /^\/comfyreel\/(builtin-voices|scene3d)\/(.+)$/.exec(u.pathname)
  if (builtin) {
    const root = join(ctx.paths.assets, builtin[1] === 'scene3d' ? 'scene3d' : 'voices')
    const p = inside(root, decodeURIComponent(builtin[2]))
    if (p && existsSync(p)) return p
  }
  // a 款研 picture already saved into the library, as nodes made before it was saved under input/kuanyan still address it
  const kuanyan = u.pathname === '/api/kuanyan/image' ? u.searchParams.get('id') : null
  if (kuanyan && /^[a-zA-Z0-9-]{1,80}$/.test(kuanyan)) {
    for (const ext of ['.jpg', '.png', '.webp', '.gif']) {
      const p = inside(join(ctx.paths.input, 'kuanyan'), kuanyan + ext)
      if (p && existsSync(p)) return p
    }
  }
  throw new Error(`not a local media URL: ${src}`)
}

const OUT_SUB = 'canvas-studio'

/** Saves bytes as a new output file and returns its reference. */
export function saveOutput(ctx: Ctx, data: Buffer | Uint8Array, ext: string, prefix = 'gen', type: 'output' | 'temp' | 'input' = 'output'): FileRef {
  const sub = OUT_SUB
  const root = typeRoot(ctx, type)!
  const dir = join(root, sub)
  mkdirSync(dir, { recursive: true })
  const name = `${prefix}_${Date.now().toString(36)}_${newId(4)}${ext.startsWith('.') ? ext : `.${ext}`}`
  const path = join(dir, name)
  writeFileSync(`${path}.tmp`, data)
  renameSync(`${path}.tmp`, path)
  return { filename: name, subfolder: sub, type }
}

/** A fresh path for a tool (ffmpeg) to write an output into. */
export function newOutputPath(ctx: Ctx, ext: string, prefix = 'gen', type: 'output' | 'temp' = 'output'): { path: string; ref: FileRef } {
  const root = typeRoot(ctx, type)!
  const dir = join(root, OUT_SUB)
  mkdirSync(dir, { recursive: true })
  const name = `${prefix}_${Date.now().toString(36)}_${newId(4)}${ext.startsWith('.') ? ext : `.${ext}`}`
  return { path: join(dir, name), ref: { filename: name, subfolder: OUT_SUB, type } }
}

export function refOfPath(ctx: Ctx, path: string): FileRef {
  for (const type of ['output', 'input', 'temp'] as const) {
    const root = typeRoot(ctx, type)!
    if (path.startsWith(root + sep)) {
      const rel = relative(root, path)
      return { filename: basename(rel), subfolder: dirname(rel) === '.' ? '' : dirname(rel).split(sep).join('/'), type }
    }
  }
  throw new Error(`not a served file: ${path}`)
}

/** Windows refuses these device names as files, and a trailing dot or space is silently dropped there. */
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i

function safeName(name: string) {
  const clean = basename(name).replace(/[^\w.\-一-鿿 ]+/g, '_').trim().replace(/[. ]+$/, '')
  if (!clean) return `upload_${newId(4)}`
  return RESERVED.test(clean) ? `_${clean}` : clean
}

/** How large one upload may be; larger files are refused before they are read into memory. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024

function tooLarge(c: { req: { header: (name: string) => string | undefined } }) {
  const length = Number(c.req.header('content-length') ?? 0)
  if (length > MAX_UPLOAD_BYTES) throw new HttpError(413, `file is larger than ${Math.round(MAX_UPLOAD_BYTES / 1024 ** 3)} GB`)
}

function uniqueIn(dir: string, name: string, overwrite: boolean) {
  if (overwrite || !existsSync(join(dir, name))) return name
  const ext = extname(name)
  const stem = name.slice(0, name.length - ext.length)
  for (let i = 1; ; i++) {
    const next = `${stem} (${i})${ext}`
    if (!existsSync(join(dir, next))) return next
  }
}

export function serveFile(path: string, extraHeaders: Record<string, string> = {}, req?: Request): Response {
  const st = statSync(path)
  const type = mimeOf(path)
  const range = req?.headers.get('range')
  const headers: Record<string, string> = { 'Content-Type': type, 'Accept-Ranges': 'bytes', ...extraHeaders }
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range)
    if (m) {
      const start = m[1] ? Number(m[1]) : Math.max(0, st.size - Number(m[2]))
      const end = m[1] && m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1
      if (start <= end && start < st.size) {
        const stream = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream
        return new Response(stream, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': String(end - start + 1) } })
      }
    }
  }
  const stream = Readable.toWeb(createReadStream(path)) as ReadableStream
  return new Response(stream, { headers: { ...headers, 'Content-Length': String(st.size) } })
}

/** Removes temp material older than a day: media copied in for remote inputs and half-written task outputs accumulate otherwise. */
export function cleanupTemp(tempRoot: string, olderThanMs = 24 * 3600 * 1000) {
  const dir = join(tempRoot, OUT_SUB)
  if (!existsSync(dir)) return 0
  const now = Date.now()
  let removed = 0
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    try {
      if (now - statSync(path).mtimeMs <= olderThanMs) continue
      rmSync(path, { recursive: true, force: true })
      removed++
    } catch { /* being written, or already gone */ }
  }
  return removed
}

/** ComfyUI-compatible file routes the canvas uses: view, upload, userdata. */
export function fileRoutes(app: Hono, ctx: Ctx) {
  app.get('/api/view', (c) => {
    const ref = { filename: c.req.query('filename') ?? '', subfolder: c.req.query('subfolder') ?? '', type: c.req.query('type') || 'output' }
    const path = refPath(ctx, ref)
    if (!path || !existsSync(path) || !statSync(path).isFile()) throw notFound('file not found')
    const headers: Record<string, string> = { 'Cache-Control': 'max-age=31536000, immutable' }
    if (path.toLowerCase().endsWith('.svg')) Object.assign(headers, { 'Content-Security-Policy': "sandbox; default-src 'none'; style-src 'unsafe-inline'" })
    return serveFile(path, headers, c.req.raw)
  })

  const upload = async (c: any) => {
    tooLarge(c)
    const body = await c.req.parseBody()
    const file = body.image ?? body.file
    if (!(file instanceof File)) throw badRequest('no file in the upload')
    const type = String(body.type || 'input')
    const sub = String(body.subfolder || '')
    const root = typeRoot(ctx, type)
    if (!root) throw badRequest('bad type')
    const dir = inside(root, sub)
    if (!dir) throw badRequest('bad subfolder')
    mkdirSync(dir, { recursive: true })
    // two uploads of the same name at once must not compute the same free name: the file itself claims it
    const wanted = safeName(file.name || 'upload.png')
    const overwrite = String(body.overwrite) === 'true'
    const data = Buffer.from(await file.arrayBuffer())
    let name = overwrite ? wanted : uniqueIn(dir, wanted, false)
    for (let i = 0; i < 20; i++) {
      try {
        writeFileSync(join(dir, name), data, overwrite ? undefined : { flag: 'wx' })
        return c.json({ name, subfolder: sub, type })
      } catch (e) {
        if (overwrite || (e as NodeJS.ErrnoException).code !== 'EEXIST') throw e
        name = uniqueIn(dir, wanted, false)
      }
    }
    throw new HttpError(409, 'could not find a free file name')
  }
  app.post('/api/upload/image', upload)
  app.post('/api/upload/file', upload)

  const userRoot = () => {
    const dir = join(ctx.paths.data, 'userdata')
    mkdirSync(dir, { recursive: true })
    return dir
  }
  app.get('/api/userdata', (c) => {
    const dir = inside(userRoot(), c.req.query('dir') ?? '')
    if (!dir || !existsSync(dir)) return c.json([])
    return c.json(readdirSync(dir).filter((f) => statSync(join(dir, f)).isFile()))
  })
  app.get('/api/userdata/:file{.+}', (c) => {
    const path = inside(userRoot(), decodeURIComponent(c.req.param('file')))
    if (!path || !existsSync(path)) throw notFound()
    return serveFile(path, {}, c.req.raw)
  })
  app.post('/api/userdata/:file{.+}', async (c) => {
    tooLarge(c)
    const rel = decodeURIComponent(c.req.param('file'))
    const path = inside(userRoot(), rel)
    if (!path) throw badRequest('bad path')
    if (existsSync(path) && c.req.query('overwrite') === 'false') return c.json({ error: 'exists' }, 409)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, Buffer.from(await c.req.arrayBuffer()))
    return c.json({ path: rel, size: statSync(path).size, modified: Date.now() })
  })
  app.delete('/api/userdata/:file{.+}', (c) => {
    const path = inside(userRoot(), decodeURIComponent(c.req.param('file')))
    if (path && existsSync(path)) rmSync(path)
    return c.body(null, 204)
  })
}
