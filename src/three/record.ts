import { muxMp4, type Bytes, type Sample } from './mp4'

export interface RecordOptions {
  width: number
  height: number
  fps: number
  duration: number
  render: (time: number) => CanvasImageSource | Promise<CanvasImageSource>
  onFrame?: (index: number, total: number, canvas: HTMLCanvasElement) => void
}

const CODECS = ['avc1.640033', 'avc1.64002a', 'avc1.640028', 'avc1.4d0028', 'avc1.42e01f']

async function pickConfig(width: number, height: number, fps: number): Promise<VideoEncoderConfig | null> {
  for (const codec of CODECS) {
    const config: VideoEncoderConfig = { codec, width, height, framerate: fps, bitrate: Math.round(width * height * fps * 0.15), avc: { format: 'avc' } }
    const { supported } = await VideoEncoder.isConfigSupported(config).catch(() => ({ supported: false }))
    if (supported) return config
  }
  return null
}

export async function canRecord(width = 1280, height = 720, fps = 30): Promise<boolean> {
  return typeof VideoEncoder !== 'undefined' && !!(await pickConfig(width, height, fps))
}

export const frameCount = (duration: number, fps: number) => Math.max(1, Math.ceil(duration * fps))

export async function recordCanvas({ width, height, fps, duration, render, onFrame }: RecordOptions): Promise<Blob> {
  const config = await pickConfig(width, height, fps)
  if (!config) throw new Error('mp4_unsupported')
  const samples: Sample[] = []
  let avcc: Bytes | null = null
  let failure = null as DOMException | null
  const encoder = new VideoEncoder({
    output: (chunk, meta) => {
      const data = new Uint8Array(chunk.byteLength)
      chunk.copyTo(data)
      samples.push({ data, key: chunk.type === 'key' })
      const description = meta?.decoderConfig?.description
      if (description && !avcc) avcc = (ArrayBuffer.isView(description) ? new Uint8Array(description.buffer, description.byteOffset, description.byteLength) : new Uint8Array(description)).slice()
    },
    error: (e) => { failure = e },
  })
  encoder.configure(config)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  const total = frameCount(duration, fps)
  const step = 1e6 / fps
  try {
    for (let i = 0; i < total; i++) {
      if (failure) throw failure
      const source = await render(i / fps)
      ctx.fillStyle = '#060608'
      ctx.fillRect(0, 0, width, height)
      ctx.drawImage(source, 0, 0, width, height)
      const frame = new VideoFrame(canvas, { timestamp: Math.round(i * step), duration: Math.round(step) })
      encoder.encode(frame, { keyFrame: i % (fps * 2) === 0 })
      frame.close()
      onFrame?.(i, total, canvas)
      while (encoder.encodeQueueSize > 4) await new Promise((r) => encoder.addEventListener('dequeue', r, { once: true }))
    }
    await encoder.flush()
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
  if (failure) throw failure
  if (!avcc || samples.length !== total) throw new Error('mp4_encode_failed')
  return muxMp4(samples, avcc, width, height, fps)
}
