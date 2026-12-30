import { vi } from 'vitest'

import { applyProjectChanges } from '../../server/projectChanges'

type Json = Record<string, any>

export interface ProjectRow { data: Json; rev: number; name: string; cover: string; created: number; updated: number; trashed?: number; customCover?: boolean }

export interface Reel {
  projects: Record<string, ProjectRow>
  versions: Record<string, Json[]>
  voices: Json[]
  items: Record<string, Json[]>
  folders: Json[]
  uploads: Json[]
  requests: { method: string; path: string; body?: Json }[]
}

const entry = (id: string, { data: _, ...row }: ProjectRow) => ({ id, ...row })

export function project(data: Json, rev = 0, extra: Partial<ProjectRow> = {}): ProjectRow {
  return { data: { ...data, rev }, rev, name: String(data.name ?? ''), cover: '', created: 1, updated: 1, ...extra }
}

export function serveReel(seed: Partial<Reel> = {}): Reel {
  const reel: Reel = { projects: {}, versions: {}, voices: [], items: {}, folders: [], uploads: [], ...seed, requests: [] }
  vi.mocked(fetch).mockImplementation(async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(input instanceof Request ? input.url : input, location.origin)
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) as Json : undefined
    reel.requests.push({ method, path: url.pathname + url.search, body })
    const voice = /^\/api\/comfyreel\/voices(?:\/([^/]+))?$/.exec(url.pathname)
    if (voice) {
      if (method === 'POST') reel.voices.unshift({ id: `v${reel.voices.length + 1}`, ...body })
      if (method === 'DELETE') reel.voices = reel.voices.filter((v) => v.id !== decodeURIComponent(voice[1]))
      return method === 'POST' ? Response.json(reel.voices[0]) : Response.json(method === 'GET' ? { voices: reel.voices } : { ok: true })
    }
    const folder = /^\/api\/comfyreel\/folders(?:\/([^/]+))?$/.exec(url.pathname)
    if (folder) {
      const id = folder[1] && decodeURIComponent(folder[1])
      const row = reel.folders.find((f) => f.id === id)
      if (method === 'GET') {
        const scope = url.searchParams.get('scope')
        if (scope !== 'subjects' && scope !== 'assets') return Response.json({ error: 'unknown scope' }, { status: 400 })
        return Response.json({ folders: reel.folders.filter((f) => f.scope === scope) })
      }
      if (method === 'POST') {
        const made = reel.folders.length + 1
        const parent = body!.parent ?? null
        // like the service: the assets library keeps no roots, and a nested folder has none either
        const root = body!.scope === 'subjects' && parent == null ? body!.root ?? null : null
        reel.folders.push({ id: `f${made}`, name: body!.name, root, parent, scope: body!.scope, created: made })
        return Response.json(reel.folders.at(-1))
      }
      if (!row) return method === 'DELETE' ? Response.json({ ok: true }) : new Response('', { status: 404 })
      if (method === 'PATCH') {
        // the service takes the fields exclusively, in this order: where it sits, then the icon, then the name
        if ('root' in body! || 'parent' in body!) {
          const parent = body!.parent ?? null
          Object.assign(row, { root: row.scope === 'subjects' && parent == null ? body!.root ?? null : null, parent })
        } else if ('cover' in body!) {
          Object.assign(row, { cover: body!.cover })
        } else {
          Object.assign(row, { name: body!.name })
        }
        return Response.json(row)
      }
      if (row.scope === 'assets') {
        const tree = (fid: string): string[] => [fid, ...reel.folders.filter((f) => f.parent === fid).flatMap((f) => tree(f.id))]
        const gone = tree(id)
        reel.folders = reel.folders.filter((f) => !gone.includes(f.id))
        reel.items['media-assets'] = (reel.items['media-assets'] ?? []).filter((a) => !gone.includes(a.folder))
        return Response.json({ ok: true })
      }
      const subjects = reel.items.subjects ?? []
      reel.items.subjects = subjects.map((s) => (s.folder !== id ? s : row.parent ? { ...s, folder: row.parent } : (({ folder: _, ...rest }) => ({ ...rest, ...(row.root && { kind: row.root }) }))(s)))
      reel.folders = reel.folders.filter((f) => f.id !== id).map((f) => (f.parent === id ? { ...f, parent: row.parent, root: row.root } : f))
      return Response.json({ ok: true })
    }
    if (/^\/api\/comfyreel\/media-assets\/import-subjects$/.test(url.pathname)) return Response.json({ moved: 0 })
    const uploads = /^\/api\/comfyreel\/uploads$/.test(url.pathname)
    if (uploads) {
      if (method === 'POST') {
        const items = body!.items as Json[]
        // the service dedupes by (src, project) inside one request, keeping the last one, and keeps the newest 3000
        const fresh = [...new Map(items.map((e) => [JSON.stringify([e.src, e.project]), e])).values()]
        const pairs = new Set(fresh.map((e) => JSON.stringify([e.src, e.project])))
        reel.uploads = reel.uploads.filter((e) => !pairs.has(JSON.stringify([e.src, e.project])))
        for (const item of fresh) reel.uploads.unshift(item)
        reel.uploads = reel.uploads.slice(0, 3000)
      }
      if (method === 'DELETE') {
        const pairs = new Set((body!.items as Json[]).map((e) => JSON.stringify([e.src, e.project])))
        reel.uploads = reel.uploads.filter((e) => !pairs.has(JSON.stringify([e.src, e.project])))
      }
      return Response.json({ entries: reel.uploads })
    }
    const item = /^\/api\/comfyreel\/(subjects|palettes|camera-moves|materials|prompt-presets|opening-presets|templates|asset-folders|media-assets)(?:\/([^/]+))?$/.exec(url.pathname)
    if (item) {
      const list = reel.items[item[1]] ??= []
      if (method === 'POST') {
        const posted = body!.items as Json[]
        const changed = new Map(posted.map((x) => [x.id, x]))
        // the service puts new items in request order at the top (the newest collection) and moves nothing on update
        const fresh = posted.filter((x) => !list.some((y) => y.id === x.id))
        list.splice(0, list.length, ...fresh, ...list.map((y) => changed.get(y.id) ?? y))
      }
      if (method === 'DELETE') reel.items[item[1]] = list.filter((x) => x.id !== decodeURIComponent(item[2]))
      return Response.json(method === 'GET' ? { items: list } : { ok: true })
    }
    const [, kind, raw, sub, rawSub] = /^\/api\/comfyreel\/(projects)(?:\/([^/]+))?(?:\/(versions|duplicate|changes))?(?:\/([^/]+))?$/.exec(url.pathname) ?? []
    const id = raw && decodeURIComponent(raw)
    const vid = rawSub && decodeURIComponent(rawSub)
    const missing = () => Response.json({ error: 'not found' }, { status: 404 })
    if (kind === 'projects') {
      const row = id ? reel.projects[id] : undefined
      if (!id) {
        const trashed = url.searchParams.get('trashed') === '1'
        return Response.json({ projects: Object.entries(reel.projects).filter(([, r]) => !!r.trashed === trashed).map(([k, r]) => entry(k, r)) })
      }
      if (sub === 'versions') {
        const list = reel.versions[id] ??= []
        if (method === 'POST') {
          const v = { id: String(list.length + 1), created: list.length + 1, nodes: body!.project.nodes.length, label: body!.label, data: body!.project }
          list.unshift(v)
          return Response.json(v)
        }
        if (method === 'DELETE') reel.versions[id] = list.filter((v) => v.id !== vid)
        const found = list.find((v) => v.id === vid)
        if (vid && method === 'GET') return found ? Response.json(found.data) : missing()
        return Response.json({ versions: list.map(({ data: _, ...v }) => v) })
      }
      if (sub === 'changes') {
        if (!row) return missing()
        if (row.rev !== body!.base) return Response.json({ error: 'conflict', rev: row.rev }, { status: 409 })
        const rev = row.rev + 1
        const data = applyProjectChanges(row.data, body as never)
        reel.projects[id] = { ...row, rev, data: { ...data, rev }, name: String(data.name ?? row.name), updated: 2 }
        return Response.json({ rev })
      }
      if (sub === 'duplicate') {
        if (!row) return missing()
        const copy = `copy-${Object.keys(reel.projects).length}`
        reel.projects[copy] = project({ ...row.data, name: body!.name }, 1)
        return Response.json(entry(copy, reel.projects[copy]))
      }
      if (method === 'GET') return row ? Response.json(row.data) : missing()
      if (method === 'DELETE') {
        delete reel.projects[id]
        return Response.json({ ok: true })
      }
      if (method === 'PUT') {
        if (row && row.rev !== body!.base) return Response.json({ error: 'conflict', rev: row.rev }, { status: 409 })
        const rev = (row?.rev ?? body!.base) + 1
        reel.projects[id] = project(body!.project, rev, { cover: row?.cover ?? '', created: row?.created ?? 1, updated: 2 })
        return Response.json(entry(id, reel.projects[id]))
      }
      if (!row) return missing()
      if (typeof body!.name === 'string') Object.assign(row, { name: body!.name, rev: row.rev + 1, data: { ...row.data, name: body!.name, rev: row.rev + 1 } })
      if ('trashed' in body!) row.trashed = body!.trashed ? Date.now() : undefined
      if ('cover' in body!) Object.assign(row, { cover: body!.cover ?? '', customCover: body!.cover !== null || undefined })
      return Response.json(entry(id, row))
    }
    return new Response('', { status: 404 })
  })
  return reel
}
