import type { MiddlewareHandler } from 'hono'

import { HttpError } from './http'

/** Requests that change state must be JSON or a multipart form: a browser cannot send either cross-site without a preflight. */
const SAFE = new Set(['GET', 'HEAD', 'OPTIONS'])

/** A canvas id or a workspace name. Dots and slashes are what make a path leave its folder, so they are not allowed. */
const PROJECT = /^[A-Za-z0-9_-]{1,64}$/

/** The project a request names, or null when it could not be one; empty means the default workspace. */
export function safeProject(value: string | null | undefined): string | null {
  const name = String(value ?? '').trim() || 'default'
  return PROJECT.test(name) ? name : null
}

/** Whether a page of this app made the request: the Origin header, when a browser sends one, must be this server. */
export function originAllowed(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return true
  if (!host) return false
  try {
    const from = new URL(origin)
    const to = new URL(`http://${host}`)
    return (from.protocol === 'http:' || from.protocol === 'https:') && from.host === to.host
  } catch {
    return false
  }
}

/** JSON bodies and multipart uploads are the only shapes the API takes. */
export const cleanType = (type: string | undefined): boolean => {
  const value = (type ?? '').toLowerCase()
  return value.startsWith('application/json') || value.startsWith('multipart/form-data')
}

export const hasBody = (length: string | undefined, type: string | undefined) => Number(length ?? 0) > 0 || !!type

/** The upload size, refusing a request that does not declare one: a chunked body could not be capped before it is read. */
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024

export function uploadLength(header: string | undefined): number {
  const length = Number(header ?? NaN)
  if (!Number.isFinite(length) || length <= 0) throw new HttpError(411, '上传必须带 Content-Length')
  if (length > MAX_UPLOAD_BYTES) throw new HttpError(413, `file is larger than ${Math.round(MAX_UPLOAD_BYTES / 1024 ** 3)} GB`)
  return length
}

/**
 * Cloud metadata services answer with the machine's credentials, so a user-supplied endpoint must not
 * reach them. Local models (Ollama, LM Studio) and intranet relays stay allowed: they are the point of
 * a custom channel.
 */
const METADATA_HOSTS = new Set(['169.254.169.254', '169.254.170.2', '100.100.100.200', 'metadata.google.internal', '::ffff:a9fe:a9fe', 'fd00:ec2::254'])

export function assertEndpoint(url: string): void {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    throw new HttpError(400, '接口地址不是合法 URL')
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') throw new HttpError(400, '接口地址只支持 http / https')
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (METADATA_HOSTS.has(host) || host.endsWith('.metadata.google.internal')) throw new HttpError(400, '接口地址不能指向云元数据服务')
}

/**
 * Keeps the local API to this app: no page of another site may read or change the canvas, and no
 * project name may point outside the folder it belongs to. A local process of the same user can
 * still call the server, as it could already read the data folder directly.
 */
export function localGuard(): MiddlewareHandler {
  return async (c, next) => {
    if (!originAllowed(c.req.header('origin'), c.req.header('host'))) {
      return c.json({ error: 'requests must come from this app' }, 403)
    }
    const project = c.req.query('project')
    if (project !== undefined && safeProject(project) === null) return c.json({ error: 'unknown project' }, 400)
    if (!SAFE.has(c.req.method) && hasBody(c.req.header('content-length'), c.req.header('content-type')) && !cleanType(c.req.header('content-type'))) {
      return c.json({ error: 'send JSON or a multipart form' }, 415)
    }
    await next()
  }
}
