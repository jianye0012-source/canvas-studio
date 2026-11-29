/** Calls to the local Canvas Studio server. File URLs keep the ComfyUI-style /api/view form the canvas stores in projects. */

export interface FileRef { filename: string; subfolder: string; type: string }

export function api(path: string, init?: RequestInit) {
  return fetch(path.startsWith('/api/') ? path : `/api${path}`, init)
}

export const send = (method: string, body: unknown): RequestInit => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })

export async function call<T>(path: string, init?: RequestInit): Promise<T | null> {
  const res = await api(path, { cache: 'no-store', ...init })
  if (res.status === 404) return null
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `${path} failed: ${res.status}`)
  return body as T
}

/** Like call(), but a missing resource is an error too. */
export async function must<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await api(path, { cache: 'no-store', ...init })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `${path} failed: ${res.status}`)
  return body as T
}

export function viewUrl(ref: FileRef): string {
  return `/api/view?${new URLSearchParams({ filename: ref.filename, subfolder: ref.subfolder, type: ref.type })}`
}

/** A media URL as a task input: tasks take the URLs themselves (ComfyUI wanted "name [type]"). */
export const annotated = (src: string): string => src

export async function uploadFile(file: Blob, name: string): Promise<string> {
  const body = new FormData()
  body.append('image', file, name)
  body.append('subfolder', 'canvas-studio')
  body.append('type', 'input')
  const res = await api('/upload/image', { method: 'POST', body })
  if (!res.ok) throw new Error(`upload failed: ${res.status}`)
  const data = await res.json()
  return viewUrl({ filename: data.name, subfolder: data.subfolder ?? 'canvas-studio', type: data.type ?? 'input' })
}

/** What identifies a file across URL spellings: subfolder, name and type of a view URL; the URL itself otherwise. */
export function fileKey(src: string): string {
  try {
    const u = new URL(src, location.origin)
    if (!u.pathname.endsWith('/view')) return src
    const q = u.searchParams
    return `${q.get('subfolder') ? `${q.get('subfolder')}/` : ''}${q.get('filename')} [${q.get('type') || 'input'}]`
  } catch {
    return src
  }
}

/** The file name a view URL points to. */
export const fileNameOf = (src: string) => new URL(src, location.origin).searchParams.get('filename') ?? src.split('/').pop() ?? src
