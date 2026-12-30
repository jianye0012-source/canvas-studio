import { spawn } from 'node:child_process'
import { closeSync, openSync, readSync } from 'node:fs'
import { extname } from 'node:path'

import { isAudio, isVideo } from './files'

let FFMPEG = 'ffmpeg'
export const setFfmpeg = (path: string) => { FFMPEG = path }
export const ffmpegPath = () => FFMPEG

export interface RunResult { code: number; stderr: string; stdout: Buffer }

/** Runs ffmpeg; rejects with the tail of its log when it fails. */
export function ffmpeg(args: string[], opts: { signal?: AbortSignal; allowFail?: boolean; input?: Buffer } = {}): Promise<RunResult> {
  return new Promise((resolve, reject) => {
    // a cancelled task must not start one more encoder: the abort may have come before this call
    if (opts.signal?.aborted) { reject(new Error('已取消')); return }
    const proc = spawn(FFMPEG, ['-hide_banner', '-nostdin', ...args], { stdio: [opts.input ? 'pipe' : 'ignore', 'pipe', 'pipe'], windowsHide: true })
    const out: Buffer[] = []
    let err = ''
    proc.stdout!.on('data', (d: Buffer) => out.push(d))
    proc.stderr!.on('data', (d: Buffer) => { err = (err + d.toString()).slice(-200_000) })
    if (opts.input) proc.stdin!.end(opts.input)
    const abort = () => proc.kill('SIGKILL')
    opts.signal?.addEventListener('abort', abort)
    proc.on('error', (e) => {
      opts.signal?.removeEventListener('abort', abort)
      reject(e)
    })
    proc.on('close', (code) => {
      opts.signal?.removeEventListener('abort', abort)
      const result = { code: code ?? -1, stderr: err, stdout: Buffer.concat(out) }
      if (code !== 0 && !opts.allowFail) reject(new Error(`ffmpeg failed (${code}): ${err.split('\n').filter(Boolean).slice(-4).join(' | ')}`))
      else resolve(result)
    })
  })
}

export interface MediaInfo { width: number; height: number; fps: [number, number]; frames: number; duration: number; audio: boolean }

function parseRate(text: string): [number, number] {
  const m = /([\d.]+) (?:fps|tbr)/.exec(text)
  if (!m) return [24, 1]
  const v = Number(m[1])
  if (Math.abs(v - 29.97) < 0.01) return [30000, 1001]
  if (Math.abs(v - 23.976) < 0.01) return [24000, 1001]
  if (Math.abs(v - 59.94) < 0.01) return [60000, 1001]
  return Number.isInteger(v) ? [v, 1] : [Math.round(v * 1000), 1000]
}

/** Width, height, frame rate, frame count, duration and whether it has sound. */
export async function mediaInfo(path: string): Promise<MediaInfo> {
  const { stderr } = await ffmpeg(['-i', path, '-map', '0:v:0?', '-c', 'copy', '-f', 'null', '-'], { allowFail: true })
  const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr)
  const duration = dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : 0
  const video = /Stream #[^\n]*Video:[^\n]*?(\d{2,5})x(\d{2,5})[^\n]*/.exec(stderr)
  const audio = /Stream #[^\n]*Audio:/.test(stderr)
  if (!video || !isVideo(path)) return { width: video ? Number(video[1]) : 0, height: video ? Number(video[2]) : 0, fps: [0, 1], frames: 0, duration, audio }
  const fps = parseRate(video[0])
  const frameMatches = [...stderr.matchAll(/frame=\s*(\d+)/g)]
  const frames = frameMatches.length ? Number(frameMatches[frameMatches.length - 1][1]) : Math.round(duration * fps[0] / fps[1])
  return { width: Number(video[1]), height: Number(video[2]), fps, frames, duration: frames ? frames * fps[1] / fps[0] : duration, audio }
}

/** Reads the pixel size from an image header (PNG, JPEG, WebP, GIF), or asks ffmpeg. */
export async function imageSize(path: string): Promise<[number, number]> {
  const head = Buffer.alloc(512 * 1024)
  const fd = openSync(path, 'r')
  const n = readSync(fd, head, 0, head.length, 0)
  closeSync(fd)
  const b = head.subarray(0, n)
  const fromHeader = headerSize(b)
  if (fromHeader) return fromHeader
  const info = await mediaInfo(path)
  return [info.width, info.height]
}

export function headerSize(b: Buffer): [number, number] | null {
  if (b.length > 24 && b.readUInt32BE(0) === 0x89504e47) return [b.readUInt32BE(16), b.readUInt32BE(20)]
  if (b.length > 10 && b.toString('ascii', 0, 3) === 'GIF') return [b.readUInt16LE(6), b.readUInt16LE(8)]
  if (b.length > 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const kind = b.toString('ascii', 12, 16)
    if (kind === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
    if (kind === 'VP8L') {
      const bits = b.readUInt32LE(21)
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1]
    }
    if (kind === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    let orientation = 1
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue }
      const marker = b[i + 1]
      const len = b.readUInt16BE(i + 2)
      if (marker === 0xe1 && b.toString('ascii', i + 4, i + 8) === 'Exif') orientation = exifOrientation(b.subarray(i + 10, i + 2 + len))
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        const h = b.readUInt16BE(i + 5)
        const w = b.readUInt16BE(i + 7)
        return orientation >= 5 && orientation <= 8 ? [h, w] : [w, h]
      }
      i += 2 + len
    }
  }
  return null
}

function exifOrientation(t: Buffer): number {
  try {
    const le = t.toString('ascii', 0, 2) === 'II'
    const u16 = (o: number) => (le ? t.readUInt16LE(o) : t.readUInt16BE(o))
    const u32 = (o: number) => (le ? t.readUInt32LE(o) : t.readUInt32BE(o))
    const ifd = u32(4)
    const count = u16(ifd)
    for (let k = 0; k < count; k++) {
      const e = ifd + 2 + k * 12
      if (u16(e) === 0x0112) return u16(e + 8)
    }
  } catch { /* no orientation */ }
  return 1
}

/** A WebP still of an image or a video (about a third in), at most `size` px on its long edge. */
export async function makeThumb(src: string, dest: string, size: number) {
  const video = isVideo(src)
  let at = 0
  if (video) {
    const info = await mediaInfo(src).catch(() => null)
    at = info?.duration ? info.duration / 3 : 0
  }
  const scale = `scale='min(${size},iw)':'min(${size},ih)':force_original_aspect_ratio=decrease`
  await ffmpeg(['-y', ...(video ? ['-ss', at.toFixed(3)] : []), '-i', src, '-frames:v', '1', '-vf', scale, '-c:v', 'libwebp', '-quality', '85', '-f', 'webp', dest])
}

/** Encodes one frame of a video (or an image) as JPEG bytes no larger than `max` px, for attaching to a chat model. */
export async function jpegOf(src: string, max = 1024): Promise<Buffer> {
  let at = 0
  if (isVideo(src)) {
    const info = await mediaInfo(src).catch(() => null)
    at = info?.duration ? info.duration / 2 : 0
  }
  const scale = `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease`
  const { stdout } = await ffmpeg([...(at ? ['-ss', at.toFixed(3)] : []), '-i', src, '-frames:v', '1', '-vf', scale, '-q:v', '4', '-f', 'image2', '-c:v', 'mjpeg', 'pipe:1'])
  return stdout
}

/** Converts any image to PNG bytes (for APIs that only take PNG). */
export async function toPng(src: string, maxEdge?: number): Promise<Buffer> {
  const vf = maxEdge ? ['-vf', `scale='min(${maxEdge},iw)':'min(${maxEdge},ih)':force_original_aspect_ratio=decrease`] : []
  const { stdout } = await ffmpeg(['-i', src, '-frames:v', '1', ...vf, '-f', 'image2', '-c:v', 'png', 'pipe:1'])
  return stdout
}

export const kindOf = (path: string): 'image' | 'video' | 'audio' => (isVideo(path) ? 'video' : isAudio(path) ? 'audio' : 'image')
export const extOf = (path: string) => extname(path).toLowerCase()
