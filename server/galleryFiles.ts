import { existsSync, mkdirSync, renameSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve, sep } from 'node:path'

import type { Ctx } from './context'
import { kvGet, newId } from './db'

/**
 * Files of the 参考图库 (anhao/ai-pose-gallery-zh), addressed by their path in that repository (`img/…`, `thumbs/…`, `data/…`):
 * taken from a local copy of the repository when the user points to one, else the copy shipped with the app (data and
 * thumbnails), else the download cache, else downloaded once from a mirror into the cache.
 */
const REPO = 'anhao/ai-pose-gallery-zh'
export const MIRRORS = [
  // jsdelivr's main edge sometimes 301s to raw.githubusercontent.com for files it hasn't cached yet (a GitHub pull-through
  // cold start), and that host is unreachable for a lot of this app's Chinese users; its other edges are independently
  // cached and usually serve the same file directly, so try them before falling back to GitHub itself.
  `https://cdn.jsdelivr.net/gh/${REPO}@main/`,
  `https://testingcf.jsdelivr.net/gh/${REPO}@main/`,
  `https://gcore.jsdelivr.net/gh/${REPO}@main/`,
  `https://raw.githubusercontent.com/${REPO}/main/`,
]

export interface GallerySettings { dir: string; source: string }

type GalleryCtx = Pick<Ctx, 'db' | 'paths'>

export const gallerySettings = (ctx: Pick<Ctx, 'db'>): GallerySettings => ({ dir: '', source: '', ...kvGet<Partial<GallerySettings>>(ctx.db, 'gallery', {}) })
export const galleryCache = (ctx: Pick<Ctx, 'paths'>) => join(ctx.paths.cache, 'gallery')

function under(root: string, rel: string): string | null {
  const base = resolve(root)
  const full = resolve(base, rel)
  return full.startsWith(base + sep) ? full : null
}

/** The repository path a gallery URL (`/img/x.png`, `/thumbs/x.jpg`, absolute or not) points to, or null for any other URL. */
export function galleryRel(src: string): string | null {
  let path: string
  try { path = new URL(src, 'http://local').pathname } catch { return null }
  if (!/^\/(img|thumbs|data)\//.test(path)) return null
  let rel: string
  try { rel = decodeURIComponent(path.slice(1)) } catch { return null }
  return rel.split('/').includes('..') ? null : rel
}

/** The gallery file already on this computer, or null when it would have to be downloaded first. */
export function galleryLocal(ctx: GalleryCtx, rel: string): string | null {
  for (const root of [gallerySettings(ctx).dir, ctx.paths.gallery, galleryCache(ctx)]) {
    const p = root ? under(root, rel) : null
    if (p && existsSync(p) && statSync(p).isFile()) return p
  }
  return null
}

const inflight = new Map<string, Promise<string>>()

/** The gallery file on disk, downloading it into the cache the first time. */
export function galleryFile(ctx: GalleryCtx, rel: string): Promise<string> {
  const local = galleryLocal(ctx, rel)
  if (local) return Promise.resolve(local)
  let p = inflight.get(rel)
  if (!p) {
    p = (async () => {
      const dest = under(galleryCache(ctx), rel)
      if (!dest) throw new Error(`bad gallery path: ${rel}`)
      const bases = [gallerySettings(ctx).source, ...MIRRORS].filter(Boolean).map((b) => (b.endsWith('/') ? b : `${b}/`))
      let last = ''
      for (const base of bases) {
        try {
          const res = await fetch(base + rel.split('/').map(encodeURIComponent).join('/'), { signal: AbortSignal.timeout(60_000) })
          if (!res.ok) { last = `${res.status} ${base}`; continue }
          const data = Buffer.from(await res.arrayBuffer())
          mkdirSync(dirname(dest), { recursive: true })
          const tmp = `${dest}.${newId(4)}.tmp`
          writeFileSync(tmp, data)
          renameSync(tmp, dest)
          return dest
        } catch (e) {
          last = e instanceof Error ? e.message : String(e)
        }
      }
      throw new Error(last || 'no mirror answered')
    })().finally(() => inflight.delete(rel))
    inflight.set(rel, p)
  }
  return p
}
