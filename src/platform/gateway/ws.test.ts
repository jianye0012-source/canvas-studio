import { afterEach, describe, expect, it, vi } from 'vitest'

const held = new Set<string>()

function fakeLocks() {
  vi.stubGlobal('navigator', {
    ...navigator,
    locks: {
      request: (name: string, _opts: unknown, cb: (lock: object | null) => unknown) => {
        if (held.has(name)) return Promise.resolve(cb(null))
        held.add(name)
        return Promise.resolve(cb({ name }))
      },
    },
  })
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
  held.clear()
  sessionStorage.clear()
})

describe('client id', () => {
  it('keeps its id for reloads and takes a new one in a duplicated tab', async () => {
    fakeLocks()
    sessionStorage.setItem('comfyreel.clientId', 'tab-1')
    const first = await import('./ws')
    await first.clientReady
    expect(first.CLIENT_ID).toBe('tab-1')
    vi.resetModules()
    const copy = await import('./ws')
    await copy.clientReady
    expect(copy.CLIENT_ID).not.toBe('tab-1')
    expect(sessionStorage.getItem('comfyreel.clientId')).toBe(copy.CLIENT_ID)
  })
})
