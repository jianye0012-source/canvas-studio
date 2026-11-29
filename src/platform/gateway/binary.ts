// ComfyUI binary websocket frames (protocol.py BinaryEventTypes): a big-endian u32 event type, then the payload
const PREVIEW_IMAGE = 1
const PREVIEW_WITH_METADATA = 4

export interface Preview { blob: Blob; promptId?: string }

export function parseFrame(buf: ArrayBuffer): Preview | null {
  if (buf.byteLength < 8) return null
  const view = new DataView(buf)
  const event = view.getUint32(0)
  if (event === PREVIEW_IMAGE) return { blob: new Blob([buf.slice(8)], { type: view.getUint32(4) === 2 ? 'image/png' : 'image/jpeg' }) }
  if (event !== PREVIEW_WITH_METADATA) return null
  const size = view.getUint32(4)
  if (8 + size > buf.byteLength) return null
  let meta: { prompt_id?: unknown; image_type?: unknown }
  try { meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, size))) } catch { return null }
  const type = typeof meta.image_type === 'string' ? meta.image_type : 'image/jpeg'
  const blob = new Blob([buf.slice(8 + size)], { type })
  return typeof meta.prompt_id === 'string' ? { blob, promptId: meta.prompt_id } : { blob }
}
