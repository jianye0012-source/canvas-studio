import type { Context } from 'hono'

/** Thrown inside a handler to answer with {error} and a status. */
export class HttpError extends Error {
  constructor(public status: number, message: string, public extra: Record<string, unknown> = {}) {
    super(message)
  }
}

export const badRequest = (message: string) => new HttpError(400, message)
export const notFound = (message = 'not found') => new HttpError(404, message)

export async function jsonBody(c: Context): Promise<Record<string, any>> {
  let body: unknown
  try { body = await c.req.json() } catch { throw badRequest('invalid JSON body') }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw badRequest('body must be an object')
  return body as Record<string, any>
}

export const isStr = (v: unknown): v is string => typeof v === 'string'
export const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v)

export function parseJson<T>(text: string | null | undefined, fallback: T): T {
  if (!text) return fallback
  try { return JSON.parse(text) as T } catch { return fallback }
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

export function errorText(e: unknown): string {
  if (e instanceof Error) return e.message || e.name
  return String(e)
}
