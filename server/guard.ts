import type { MiddlewareHandler } from 'hono'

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
