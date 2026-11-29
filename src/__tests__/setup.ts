import { vi } from 'vitest'

const WORKFLOWS = import.meta.glob<object>('../../workflows/*.json', { eager: true, import: 'default' })

const workflow = (name: string) => WORKFLOWS[`../../workflows/${name}`]

vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
  const url = new URL(input, location.origin)
  if (url.pathname === '/api/comfyreel/media-info') {
    const { w, h, d, audio } = dims(url.searchParams.get('url') ?? '')
    return Response.json({ width: w, height: h, fps: [24, 1], frames: Math.round(d * 24), duration: d, audio })
  }
  const name = url.pathname.match(/^\/comfyreel\/workflows\/(.+)$/)?.[1]
  const graph = name && workflow(decodeURIComponent(name))
  return graph ? new Response(JSON.stringify(graph), { headers: { 'Content-Type': 'application/json' } }) : new Response('', { status: 404 })
}))

class FakeSocket {
  static CLOSED = 3
  readyState = 0
  onmessage: ((e: MessageEvent) => void) | null = null
  onclose: (() => void) | null = null
  close() {
    this.readyState = FakeSocket.CLOSED
  }
}

vi.stubGlobal('WebSocket', FakeSocket)

const dims = (src: string) => {
  const q = new URL(src, location.origin).searchParams
  return { w: Number(q.get('w') ?? 1024), h: Number(q.get('h') ?? 768), d: Number(q.get('d') ?? 5), audio: q.has('audio') }
}

class FakeImage {
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  naturalWidth = 0
  naturalHeight = 0
  set src(value: string) {
    const { w, h } = dims(value)
    this.naturalWidth = w
    this.naturalHeight = h
    queueMicrotask(() => this.onload?.())
  }
}

vi.stubGlobal('Image', FakeImage)

const meta = new WeakMap<HTMLMediaElement, ReturnType<typeof dims>>()

Object.defineProperties(HTMLMediaElement.prototype, {
  src: {
    configurable: true,
    set(this: HTMLMediaElement, value: string) {
      meta.set(this, dims(value))
      queueMicrotask(() => {
        this.onloadedmetadata?.(new Event('loadedmetadata'))
        this.onloadeddata?.(new Event('loadeddata'))
      })
    },
  },
  duration: { configurable: true, get(this: HTMLMediaElement) { return meta.get(this)?.d ?? NaN } },
  videoWidth: { configurable: true, get(this: HTMLMediaElement) { return meta.get(this)?.w ?? 0 } },
  videoHeight: { configurable: true, get(this: HTMLMediaElement) { return meta.get(this)?.h ?? 0 } },
  captureStream: { configurable: true, value(this: HTMLMediaElement) { return { getAudioTracks: () => (meta.get(this)?.audio ? [{}] : []) } } },
})
