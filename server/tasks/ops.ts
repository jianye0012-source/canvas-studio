import { closeSync, openSync, readSync, writeFileSync } from 'node:fs'

import type { Ctx } from '../context'
import { localPathOf, newOutputPath, readMedia, viewUrl } from '../files'
import type { GenOutput, RunCtl } from '../channels/protocol'
import { ffmpeg, mediaInfo, imageSize } from '../media'
import { atempo, renderTimeline, type TimelineSpec } from './timeline'
import { panoramaGlb } from './pano3d'

/** Steps run on a model's output before it is handed back: fit to a size, paste into the source through a mask, key out a colour. */
export interface Post {
  fit?: { width: number; height: number; mode?: 'cover' | 'contain' | 'stretch' }
  composite?: { base: string; mask: string; feather?: number; invert?: boolean }
  chromakey?: { color?: string; similarity?: number; blend?: number }
  trim?: { start?: number; end?: number }
  /** sound steps for speech, music and effects */
  audio?: { voice?: { pitch?: number; intensity?: number; timbre?: number; effect?: string }; semitones?: number; db?: number; loudness?: number }
  /** lays a sound under a video: replaces its audio, or mixes with it */
  soundtrack?: { src: string; mix?: boolean }
  /** a transparent picture laid over the result */
  overlay?: { src: string }
  /** the result video pasted onto a source video through a still mask */
  videoComposite?: { base: string; mask: string; feather?: number }
}

const VOICE_FX: Record<string, string[]> = {
  none: [],
  spacious_echo: ['apad=pad_dur=1.5', 'aecho=1:0.9:300|600:0.45|0.25'],
  auditorium_echo: ['highpass=f=180', 'lowpass=f=7000', 'apad=pad_dur=1', 'aecho=1:0.8:35|60|95|140:0.4|0.32|0.25|0.18'],
  lofi_telephone: ['highpass=f=300', 'highpass=f=300', 'lowpass=f=3400', 'lowpass=f=3400', 'acrusher=bits=6:mix=0.4', 'volume=1.4'],
  robotic: ["afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75", 'volume=3'],
}

/** ComfyReel's voice effect, as ffmpeg filters: pitch, intensity and timbre from -100 to 100, then an effect. */
export function voiceChain(rate: number, pitch = 0, intensity = 0, timbre = 0, effect = 'none'): string[] {
  const p = pitch / 100
  const i = intensity / 100
  const m = timbre / 100
  const steps: string[] = []
  if (p) {
    const k = 2 ** ((2 * p) / 12)
    steps.push(`asetrate=${Math.round(rate * k)}`, `aresample=${rate}`, `atempo=${(1 / k).toFixed(6)}`, `equalizer=f=200:t=o:w=2:g=${(-4 * p).toFixed(2)}`, `equalizer=f=4000:t=o:w=2:g=${(4 * p).toFixed(2)}`)
  }
  if (i < 0) steps.push(`acompressor=threshold=0.1:ratio=${(1 - 5 * i).toFixed(2)}:attack=5:release=80:makeup=${(1 - 2 * i).toFixed(2)}`, `equalizer=f=2500:t=o:w=1.5:g=${(-5 * i).toFixed(2)}`)
  else if (i > 0) steps.push(`lowpass=f=${(16000 - 10000 * i).toFixed(0)}`, `equalizer=f=2500:t=o:w=1.5:g=${(-5 * i).toFixed(2)}`, `volume=${(1 - 0.3 * i).toFixed(3)}`)
  if (m) steps.push(`equalizer=f=180:t=o:w=1.5:g=${(-6 * m).toFixed(2)}`, `equalizer=f=6500:t=o:w=1.5:g=${(6 * m).toFixed(2)}`)
  return [...steps, ...(VOICE_FX[effect] ?? [])]
}

const out = (ctx: Ctx, ext: string, prefix = 'edit') => newOutputPath(ctx, ext, prefix)
const done = (...refs: { ref: { filename: string; subfolder: string; type: string } }[]): GenOutput => ({ files: refs.map((r) => ({ url: viewUrl(r.ref), ext: '' })) })

/** A media URL as a local path ffmpeg can open; remote and inline media are written to a temp file first. */
async function pathOf(ctx: Ctx, src: string): Promise<string> {
  try { return localPathOf(ctx, src) } catch { /* not local */ }
  const m = await readMedia(ctx, src)
  const ext = ({ 'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'video/mp4': '.mp4', 'audio/mpeg': '.mp3', 'audio/wav': '.wav' } as Record<string, string>)[m.mime.split(';')[0]] ?? '.bin'
  const { path } = newOutputPath(ctx, ext, 'src', 'temp')
  writeFileSync(path, m.data)
  return path
}

/**
 * How a mask picture reads, as in ComfyUI: a picture with transparency marks the transparent part (mask = 1 - alpha);
 * an opaque one marks its white part.
 */
function hasAlpha(path: string): boolean {
  try {
    const fd = openSync(path, 'r')
    const head = Buffer.alloc(32)
    readSync(fd, head, 0, 32, 0)
    closeSync(fd)
    if (head.readUInt32BE(0) === 0x89504e47) return head[25] === 4 || head[25] === 6
    if (head.toString('ascii', 0, 4) === 'RIFF' && head.toString('ascii', 12, 16) === 'VP8X') return (head[20] & 0x10) !== 0
  } catch { /* unreadable: treat as opaque */ }
  return false
}

const maskFilter = (path: string) => (hasAlpha(path) ? 'format=rgba,alphaextract,negate' : 'format=gray')

const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d)
const even = (n: number) => Math.max(2, Math.round(n / 2) * 2)

function fitFilter(w: number, h: number, mode: string = 'cover') {
  if (mode === 'stretch') return `scale=${w}:${h}`
  if (mode === 'contain') return `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2:color=black@0`
  return `scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h}`
}

const EFFECTS: Record<string, string> = {
  radio: 'highpass=f=300,lowpass=f=3400,acompressor=threshold=-20dB:ratio=4,volume=1.5',
  phone: 'highpass=f=500,lowpass=f=2800,acrusher=bits=10:mix=0.3',
  echo: 'aecho=0.8:0.85:350:0.35',
  reverb: 'aecho=0.8:0.9:60|90|120:0.4|0.3|0.2',
  hall: 'aecho=0.8:0.88:500|800:0.35|0.25',
  robot: 'afftfilt=real=\'hypot(re,im)*sin(0)\':imag=\'hypot(re,im)*cos(0)\':win_size=512:overlap=0.75',
  whisper: 'afftfilt=real=\'hypot(re,im)*cos((random(0)*2-1)*2*3.14)\':imag=\'hypot(re,im)*sin((random(1)*2-1)*2*3.14)\':win_size=128:overlap=0.8',
  underwater: 'lowpass=f=500,aecho=0.8:0.7:40:0.4',
  megaphone: 'highpass=f=600,lowpass=f=3000,acrusher=bits=8:mix=0.5,volume=2',
  monster: 'asetrate=44100*0.7,aresample=44100,atempo=1.4286',
  chipmunk: 'asetrate=44100*1.5,aresample=44100,atempo=0.6667',
}

/** Local media operations (ffmpeg): what the canvas tools used to do with ComfyUI utility nodes. */
export async function runMediaOp(ctx: Ctx, p: Record<string, any>, run: RunCtl): Promise<GenOutput> {
  const src = async (key = 'src') => pathOf(ctx, String(p[key] ?? ''))
  const sig = { signal: run.signal }
  switch (p.op) {
    case 'timeline.render': {
      const spec = (typeof p.timeline === 'string' ? JSON.parse(p.timeline) : p.timeline) as TimelineSpec
      const paths = new Map<string, string>()
      const all = [...(spec.video ?? []).map((v) => v.src), ...(spec.audio ?? []).map((a) => a.src), ...(spec.overlays ?? []).map((o) => o.image)]
      for (const s of all) if (!paths.has(s)) paths.set(s, await pathOf(ctx, s))
      const o = out(ctx, spec.format === 'webm' ? '.webm' : '.mp4', p.prefix ?? 'edit')
      await renderTimeline(spec, (s) => paths.get(s)!, o.path, run)
      return done(o)
    }
    case 'pano.mesh': {
      // a panorama to a 3D space for the director: depth from the bundled model, or from a depth picture a channel model made
      const glb = await panoramaGlb(ctx, await src(), p.depth ? await src('depth') : null, run)
      const o = out(ctx, '.glb', 'pano3d')
      writeFileSync(o.path, glb)
      return done(o)
    }
    case 'image.fit': {
      const o = out(ctx, '.png')
      await ffmpeg(['-y', '-i', await src(), '-frames:v', '1', '-vf', fitFilter(Math.round(p.width), Math.round(p.height), p.mode), o.path], sig)
      return done(o)
    }
    case 'image.scale': {
      const o = out(ctx, '.png')
      const f = num(p.factor, 2)
      const sharpen = p.sharpen !== false ? ',unsharp=5:5:0.8:5:5:0.0' : ''
      await ffmpeg(['-y', '-i', await src(), '-frames:v', '1', '-vf', `scale=iw*${f}:ih*${f}:flags=lanczos${sharpen}`, o.path], sig)
      return done(o)
    }
    case 'image.crop': {
      const o = out(ctx, '.png')
      await ffmpeg(['-y', '-i', await src(), '-frames:v', '1', '-vf', `crop=${Math.round(p.w)}:${Math.round(p.h)}:${Math.round(p.x)}:${Math.round(p.y)}`, o.path], sig)
      return done(o)
    }
    case 'image.pad': {
      // the picture on a larger canvas, and a mask that is white where the new area is (for outpainting)
      const path = await src()
      const [w, h] = await imageSize(path)
      const [l, t, r, b] = [p.left, p.top, p.right, p.bottom].map((v) => Math.max(0, Math.round(num(v, 0))))
      const W = w + l + r
      const H = h + t + b
      const img = out(ctx, '.png')
      const mask = out(ctx, '.png', 'mask')
      await ffmpeg(['-y', '-i', path, '-frames:v', '1', '-vf', `format=rgba,pad=${W}:${H}:${l}:${t}:color=${p.color ?? 'gray'}`, img.path], sig)
      await ffmpeg(['-y', '-f', 'lavfi', '-i', `color=white:s=${W}x${H}`, '-f', 'lavfi', '-i', `color=black:s=${w}x${h}`, '-filter_complex', `[0][1]overlay=${l}:${t},format=gray`, '-frames:v', '1', mask.path], sig)
      return done(img, mask)
    }
    case 'image.composite': {
      return done(await composite(ctx, String(p.base), String(p.overlay), p.mask ? String(p.mask) : undefined, num(p.feather, 0), !!p.invert, run))
    }
    case 'image.stitch': {
      const srcs: string[] = await Promise.all((p.srcs as string[]).map((s) => pathOf(ctx, s)))
      if (!srcs.length) throw new Error('没有图片')
      const cell = Math.round(num(p.cell, 512))
      const cols = p.direction === 'v' ? 1 : p.direction === 'h' ? srcs.length : Math.max(1, Math.round(num(p.cols, Math.ceil(Math.sqrt(srcs.length)))))
      const rows = Math.ceil(srcs.length / cols)
      const o = out(ctx, '.png', 'collage')
      const parts = srcs.map((_, i) => `[${i}:v]scale=${cell}:${cell}:force_original_aspect_ratio=decrease,pad=${cell}:${cell}:(ow-iw)/2:(oh-ih)/2:color=white[c${i}]`)
      const layout = srcs.map((_, i) => `${(i % cols) * cell}_${Math.floor(i / cols) * cell}`).join('|')
      const graph = srcs.length === 1 ? `${parts[0]};[c0]null[outv]` : `${parts.join(';')};${srcs.map((_, i) => `[c${i}]`).join('')}xstack=inputs=${srcs.length}:layout=${layout}:fill=white[outv]`
      await ffmpeg(['-y', ...srcs.flatMap((s) => ['-i', s]), '-filter_complex', graph, '-map', '[outv]', '-frames:v', '1', o.path], sig)
      void rows
      return done(o)
    }
    case 'image.split': {
      const path = await src()
      const [w, h] = await imageSize(path)
      const rows = Math.max(1, Math.round(num(p.rows, 2)))
      const cols = Math.max(1, Math.round(num(p.cols, 2)))
      const cw = Math.floor(w / cols)
      const ch = Math.floor(h / rows)
      const outs = []
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const o = out(ctx, '.png', 'cell')
        await ffmpeg(['-y', '-i', path, '-frames:v', '1', '-vf', `crop=${cw}:${ch}:${c * cw}:${r * ch}`, o.path], sig)
        outs.push(o)
      }
      return done(...outs)
    }
    case 'image.chromakey': {
      const o = out(ctx, '.png', 'cutout')
      await ffmpeg(['-y', '-i', await src(), '-frames:v', '1', '-vf', `format=rgba,colorkey=${p.color ?? '0x00FF00'}:${num(p.similarity, 0.3)}:${num(p.blend, 0.08)},despill=type=green`, o.path], sig)
      return done(o)
    }
    case 'image.mask-overlay': {
      // paints the masked area in a colour, so an editing model can see which part to change
      const path = await src()
      const maskPath = await src('mask')
      const [w, h] = await imageSize(path)
      const o = out(ctx, '.png')
      await ffmpeg(['-y', '-i', path, '-i', maskPath, '-f', 'lavfi', '-i', `color=${p.color ?? 'red'}@0.55:s=${w}x${h}`, '-filter_complex',
        `[1:v]${maskFilter(maskPath)},scale=${w}:${h}[m];[2:v]format=rgba[cc];[cc][m]alphamerge[c];[0:v][c]overlay=0:0`, '-frames:v', '1', o.path], sig)
      return done(o)
    }
    case 'image.mask': {
      // a white-on-black mask from rectangles and circles (box and point selections)
      const W = Math.round(p.width)
      const H = Math.round(p.height)
      const shapes: string[] = []
      for (const r of p.rects ?? []) shapes.push(`(between(X,${Math.round(r.x)},${Math.round(r.x + r.width)})*between(Y,${Math.round(r.y)},${Math.round(r.y + r.height)}))`)
      for (const c of p.circles ?? []) shapes.push(`lte(hypot(X-${Math.round(c.x)},Y-${Math.round(c.y)}),${Math.round(c.r ?? 40)})`)
      const expr = shapes.length ? `if(${shapes.join('+')},${p.invert ? 0 : 255},${p.invert ? 255 : 0})` : '0'
      const o = out(ctx, '.png', 'mask')
      await ffmpeg(['-y', '-f', 'lavfi', '-i', `color=black:s=${W}x${H}`, '-frames:v', '1', '-vf', `format=gray,geq=lum='${expr}'`, o.path], sig)
      return done(o)
    }
    case 'image.flip': {
      const o = out(ctx, '.png')
      await ffmpeg(['-y', '-i', await src(), '-frames:v', '1', '-vf', p.vertical ? 'vflip' : 'hflip', o.path], sig)
      return done(o)
    }
    case 'image.grade': {
      const o = out(ctx, '.png')
      const eq = `eq=brightness=${num(p.brightness, 0)}:contrast=${num(p.contrast, 1)}:saturation=${num(p.saturation, 1)}:gamma=${num(p.gamma, 1)}`
      const tint = p.temperature ? `,colortemperature=temperature=${Math.round(6500 - num(p.temperature, 0) * 30)}` : ''
      await ffmpeg(['-y', '-i', await src(), '-frames:v', '1', '-vf', eq + tint, o.path], sig)
      return done(o)
    }
    case 'video.trim': {
      const o = out(ctx, '.mp4', 'trim')
      const start = num(p.start, 0)
      await ffmpeg(['-y', '-ss', String(start), '-i', await src(), ...(p.end !== undefined ? ['-t', String(Math.max(0.05, num(p.end, 0) - start))] : []), '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart', o.path], sig)
      return done(o)
    }
    case 'video.crop': {
      const o = out(ctx, '.mp4', 'crop')
      await ffmpeg(['-y', '-i', await src(), '-vf', `crop=${even(p.w)}:${even(p.h)}:${Math.round(p.x)}:${Math.round(p.y)}`, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'copy', o.path], sig)
      return done(o)
    }
    case 'video.delogo': {
      // paints boxed areas out from their surroundings; boxes are fractions of the frame
      const path = await src()
      const info = await mediaInfo(path)
      const W = info.width
      const H = info.height
      const filters = (p.boxes as { x: number; y: number; w: number; h: number }[]).map((b) => {
        const x = Math.max(1, Math.min(W - 3, Math.round(b.x * W)))
        const y = Math.max(1, Math.min(H - 3, Math.round(b.y * H)))
        const w = Math.max(2, Math.min(W - x - 1, Math.round(b.w * W)))
        const h = Math.max(2, Math.min(H - y - 1, Math.round(b.h * H)))
        return `delogo=x=${x}:y=${y}:w=${w}:h=${h}`
      })
      const o = out(ctx, '.mp4', 'clean')
      await ffmpeg(['-y', '-i', path, '-vf', filters.length ? filters.join(',') : 'null', '-c:v', 'libx264', '-crf', '18', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'copy', o.path], sig)
      return done(o)
    }
    case 'video.chromakey': {
      // keys out a colour (the backdrop) into a VP9 video with alpha
      const o = out(ctx, '.webm', 'matte')
      const color = String(p.color ?? '0x00b140').replace('#', '0x')
      await ffmpeg(['-y', '-i', await src(), '-vf', `format=rgba,colorkey=${color}:${num(p.similarity, 0.25)}:${num(p.blend, 0.08)}`, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '30', '-row-mt', '1', '-c:a', 'libopus', o.path], sig)
      return done(o)
    }
    case 'video.masked': {
      // the new video over the source through a still (feathered) mask; length and sound of the source
      const base = await src('base')
      const top = await src()
      const maskPath = await src('mask')
      const info = await mediaInfo(base)
      const blur = num(p.feather, 12) > 0 ? `,gblur=sigma=${Math.max(1, num(p.feather, 12) / 2)}` : ''
      const o = out(ctx, '.mp4', 'masked')
      const graph = `[1:v]scale=${info.width}:${info.height},fps=${info.fps[0]}/${info.fps[1]},format=rgba[t];[2:v]${maskFilter(maskPath)},scale=${info.width}:${info.height}${blur}[m];[t][m]alphamerge[tm];[0:v][tm]overlay=0:0:eof_action=pass:shortest=0[v]`
      await ffmpeg(['-y', '-i', base, '-i', top, '-loop', '1', '-i', maskPath, '-filter_complex', graph, '-map', '[v]', '-map', '0:a?', '-t', String(info.duration), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'copy', o.path], sig)
      return done(o)
    }
    case 'video.scale': {
      const o = out(ctx, '.mp4', 'scale')
      const vf = p.factor ? `scale=trunc(iw*${num(p.factor, 2)}/2)*2:trunc(ih*${num(p.factor, 2)}/2)*2:flags=lanczos,unsharp=5:5:0.6` : fitFilter(even(p.width), even(p.height), p.mode)
      await ffmpeg(['-y', '-i', await src(), '-vf', vf, '-c:v', 'libx264', '-crf', '17', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'copy', o.path], sig)
      return done(o)
    }
    case 'video.mute': {
      const o = out(ctx, '.mp4', 'mute')
      await ffmpeg(['-y', '-i', await src(), '-an', '-c:v', 'copy', o.path], sig)
      return done(o)
    }
    case 'video.extract-audio': {
      const o = out(ctx, '.mp3', 'audio')
      await ffmpeg(['-y', '-i', await src(), '-vn', '-c:a', 'libmp3lame', '-q:a', '2', o.path], sig)
      return done(o)
    }
    case 'video.frames': {
      // stills at given times (seconds); "last" takes the final frame
      const path = await src()
      const info = await mediaInfo(path)
      const times: number[] = (p.at as (number | 'last' | 'first')[] ?? ['last']).map((t) => (t === 'last' ? Math.max(0, info.duration - 1 / Math.max(1, info.fps[0] / info.fps[1])) : t === 'first' ? 0 : Number(t)))
      const outs = []
      for (const t of times) {
        const o = out(ctx, '.png', 'frame')
        if (t >= info.duration - 0.2) await ffmpeg(['-y', '-sseof', '-0.3', '-i', path, '-update', '1', '-frames:v', '1', '-q:v', '1', o.path], sig).catch(() => ffmpeg(['-y', '-ss', String(Math.max(0, t - 0.1)), '-i', path, '-frames:v', '1', o.path], sig))
        else await ffmpeg(['-y', '-ss', String(Math.max(0, t)), '-i', path, '-frames:v', '1', o.path], sig)
        outs.push(o)
      }
      return done(...outs)
    }
    case 'video.replace-audio': {
      const o = out(ctx, '.mp4', 'dub')
      const mix = p.mix ? `[0:a][1:a]amix=inputs=2:normalize=0:duration=first[a]` : '[1:a]anull[a]'
      await ffmpeg(['-y', '-i', await src(), '-i', await src('audio'), '-filter_complex', mix, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-shortest', o.path], sig).catch(() =>
        ffmpeg(['-y', '-i', localPathOf(ctx, String(p.src)), '-i', localPathOf(ctx, String(p.audio)), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-shortest', o.path], sig))
      return done(o)
    }
    case 'video.speed': {
      const f = num(p.factor, 1)
      const o = out(ctx, '.mp4', 'speed')
      const info = await mediaInfo(await src())
      await ffmpeg(['-y', '-i', await src(), '-filter_complex', `[0:v]setpts=PTS/${f}[v]${info.audio ? `;[0:a]${atempo(f)}[a]` : ''}`, '-map', '[v]', ...(info.audio ? ['-map', '[a]'] : []), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', o.path], sig)
      return done(o)
    }
    case 'video.reverse': {
      const o = out(ctx, '.mp4', 'reverse')
      await ffmpeg(['-y', '-i', await src(), '-vf', 'reverse', '-af', 'areverse', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', o.path], sig).catch(() => ffmpeg(['-y', '-i', localPathOf(ctx, String(p.src)), '-vf', 'reverse', '-an', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', o.path], sig))
      return done(o)
    }
    case 'video.fps': {
      const o = out(ctx, '.mp4', 'fps')
      const interp = p.smooth ? `minterpolate=fps=${num(p.fps, 30)}:mi_mode=mci` : `fps=${num(p.fps, 30)}`
      await ffmpeg(['-y', '-i', await src(), '-vf', interp, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'copy', o.path], sig)
      return done(o)
    }
    case 'video.webm': {
      const o = out(ctx, '.webm', 'webm')
      await ffmpeg(['-y', '-i', await src(), '-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-row-mt', '1', ...(p.alpha ? ['-pix_fmt', 'yuva420p'] : []), '-c:a', 'libopus', o.path], sig)
      return done(o)
    }
    case 'video.concat': {
      const clips: string[] = await Promise.all((p.srcs as string[]).map((s) => pathOf(ctx, s)))
      const infos = await Promise.all(clips.map((c) => mediaInfo(c)))
      const W = even(num(p.width, infos[0]?.width || 1280))
      const H = even(num(p.height, infos[0]?.height || 720))
      const fps = num(p.fps, 30)
      const withAudio = infos.every((i) => i.audio)
      const parts = clips.map((_, i) => `[${i}:v]${fitFilter(W, H, 'contain').replace('color=black@0', 'color=black')},fps=${fps},format=yuv420p,setsar=1[v${i}]${withAudio ? `;[${i}:a]aresample=48000,aformat=channel_layouts=stereo[a${i}]` : ''}`)
      const join = clips.map((_, i) => `[v${i}]${withAudio ? `[a${i}]` : ''}`).join('')
      const o = out(ctx, '.mp4', 'concat')
      await ffmpeg(['-y', ...clips.flatMap((c) => ['-i', c]), '-filter_complex', `${parts.join(';')};${join}concat=n=${clips.length}:v=1:a=${withAudio ? 1 : 0}[v]${withAudio ? '[a]' : ''}`, '-map', '[v]', ...(withAudio ? ['-map', '[a]'] : []), '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', o.path], sig)
      return done(o)
    }
    case 'video.from-images': {
      const imgs: string[] = await Promise.all((p.images as string[]).map((s) => pathOf(ctx, s)))
      const each = num(p.seconds, 1)
      const W = even(num(p.width, 1280))
      const H = even(num(p.height, 720))
      const o = out(ctx, '.mp4', 'slides')
      const parts = imgs.map((_, i) => `[${i}:v]${fitFilter(W, H, 'contain').replace('color=black@0', 'color=black')},fps=30,format=yuv420p,setsar=1[v${i}]`)
      await ffmpeg(['-y', ...imgs.flatMap((s) => ['-loop', '1', '-t', String(each), '-i', s]), '-filter_complex', `${parts.join(';')};${imgs.map((_, i) => `[v${i}]`).join('')}concat=n=${imgs.length}:v=1:a=0[v]`, '-map', '[v]', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', o.path], sig)
      return done(o)
    }
    case 'video.subtitles': {
      // burns cues ({start, end, text}) into the picture
      const path = await src()
      const srt = (p.cues as { start: number; end: number; text: string }[]).map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join('\n')
      const sub = newOutputPath(ctx, '.srt', 'subs', 'temp')
      writeFileSync(sub.path, srt)
      const style = `FontName=${p.font ?? 'Noto Sans CJK SC'},FontSize=${num(p.size, 18)},PrimaryColour=&H00FFFFFF,OutlineColour=&H80000000,BorderStyle=1,Outline=2,Shadow=0,MarginV=${num(p.margin, 30)}`
      const o = out(ctx, '.mp4', 'subtitled')
      const esc = sub.path.replace(/\\/g, '/').replace(/:/g, '\\:').replace(/'/g, "\\'")
      await ffmpeg(['-y', '-i', path, '-vf', `subtitles='${esc}':force_style='${style}'`, '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-c:a', 'copy', o.path], sig)
      return done(o)
    }
    case 'audio.trim': {
      const o = out(ctx, '.mp3', 'trim')
      const start = num(p.start, 0)
      await ffmpeg(['-y', '-ss', String(start), '-i', await src(), ...(p.end !== undefined ? ['-t', String(Math.max(0.05, num(p.end, 0) - start))] : []), '-vn', '-c:a', 'libmp3lame', '-q:a', '2', o.path], sig)
      return done(o)
    }
    case 'audio.concat': {
      const srcs: string[] = await Promise.all((p.srcs as string[]).map((s) => pathOf(ctx, s)))
      const gap = num(p.gap, 0)
      const o = out(ctx, '.mp3', 'concat')
      const parts = srcs.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo${gap ? `,apad=pad_dur=${gap}` : ''}[a${i}]`)
      await ffmpeg(['-y', ...srcs.flatMap((s) => ['-i', s]), '-filter_complex', `${parts.join(';')};${srcs.map((_, i) => `[a${i}]`).join('')}concat=n=${srcs.length}:v=0:a=1[a]`, '-map', '[a]', '-c:a', 'libmp3lame', '-q:a', '2', o.path], sig)
      return done(o)
    }
    case 'audio.mix': {
      const tracks = p.tracks as { src: string; at?: number; volume?: number }[]
      const paths = await Promise.all(tracks.map((t) => pathOf(ctx, t.src)))
      const o = out(ctx, '.mp3', 'mix')
      const parts = tracks.map((t, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${num(t.volume, 1)},adelay=${Math.round(num(t.at, 0) * 1000)}:all=1[a${i}]`)
      await ffmpeg(['-y', ...paths.flatMap((s) => ['-i', s]), '-filter_complex', `${parts.join(';')};${tracks.map((_, i) => `[a${i}]`).join('')}amix=inputs=${tracks.length}:normalize=0:duration=longest${p.duration ? `,atrim=duration=${num(p.duration, 0)}` : ''}[a]`, '-map', '[a]', '-c:a', 'libmp3lame', '-q:a', '2', o.path], sig)
      return done(o)
    }
    case 'audio.volume':
      return done(await audioFilter(ctx, await src(), `volume=${num(p.db, 0)}dB`, run))
    case 'audio.pitch': {
      const ratio = 2 ** (num(p.semitones, 0) / 12)
      return done(await audioFilter(ctx, await src(), `asetrate=44100*${ratio.toFixed(5)},aresample=44100,${atempo(1 / ratio)}`, run, ['-ar', '44100']))
    }
    case 'audio.speed':
      return done(await audioFilter(ctx, await src(), atempo(num(p.factor, 1)), run))
    case 'audio.loudness':
      return done(await audioFilter(ctx, await src(), `loudnorm=I=${num(p.lufs, -16)}:TP=-1.5:LRA=11`, run))
    case 'audio.denoise':
      return done(await audioFilter(ctx, await src(), `highpass=f=70,afftdn=nr=${Math.round(num(p.strength, 0.6) * 30 + 6)}:nf=-40:tn=1`, run))
    case 'audio.voice': {
      const chain = voiceChain(44100, num(p.pitch, 0), num(p.intensity, 0), num(p.timbre, 0), String(p.effect ?? 'none'))
      return done(await audioFilter(ctx, await src(), ['aresample=44100', ...chain].join(','), run))
    }
    case 'audio.level': {
      // brings quiet generated sound to a set loudness, keeping peaks under -1 dB
      return done(await audioFilter(ctx, await src(), `loudnorm=I=${num(p.lufs, -18)}:TP=-1:LRA=11`, run))
    }
    case 'audio.effect': {
      const chain = EFFECTS[String(p.effect)] ?? EFFECTS.radio
      return done(await audioFilter(ctx, await src(), `aresample=44100,${chain}`, run))
    }
    case 'audio.separate': {
      // a rough split without a separation model: centre-panned voice against the side signal
      const path = await src()
      const vocals = out(ctx, '.mp3', 'vocals')
      const music = out(ctx, '.mp3', 'accompaniment')
      await ffmpeg(['-y', '-i', path, '-af', 'pan=stereo|c0=0.5*c0+0.5*c1|c1=0.5*c0+0.5*c1,highpass=f=120,lowpass=f=7000', '-c:a', 'libmp3lame', '-q:a', '2', vocals.path], sig)
      await ffmpeg(['-y', '-i', path, '-af', 'pan=stereo|c0=c0-c1|c1=c1-c0', '-c:a', 'libmp3lame', '-q:a', '2', music.path], sig)
      return done(vocals, music)
    }
    case 'audio.silence': {
      const o = out(ctx, '.mp3', 'silence')
      await ffmpeg(['-y', '-f', 'lavfi', '-i', `anullsrc=r=44100:cl=stereo`, '-t', String(num(p.seconds, 1)), '-c:a', 'libmp3lame', '-q:a', '4', o.path], sig)
      return done(o)
    }
    case 'audio.to-video': {
      // a still picture (or black) for the length of a sound, e.g. to feed a lip-sync model
      const audio = await src('audio')
      const info = await mediaInfo(audio)
      const o = out(ctx, '.mp4', 'still')
      const pic = p.image ? ['-loop', '1', '-i', await src('image')] : ['-f', 'lavfi', '-i', `color=black:s=${even(num(p.width, 1280))}x${even(num(p.height, 720))}:r=30`]
      await ffmpeg(['-y', ...pic, '-i', audio, '-t', String(info.duration || 5), '-c:v', 'libx264', '-tune', 'stillimage', '-pix_fmt', 'yuv420p', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:a', 'aac', '-shortest', o.path], sig)
      return done(o)
    }
    default:
      throw new Error(`不支持的本地处理：${p.op}`)
  }
}

async function audioFilter(ctx: Ctx, path: string, af: string, run: RunCtl, extra: string[] = []) {
  const o = out(ctx, '.mp3', 'audio')
  await ffmpeg(['-y', '-i', path, '-vn', '-af', af, ...extra, '-c:a', 'libmp3lame', '-q:a', '2', o.path], { signal: run.signal })
  return o
}

const srtTime = (s: number) => {
  const ms = Math.max(0, Math.round(s * 1000))
  const pad = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`
}

/** The overlay pasted onto the base through a (feathered) mask, at the base's size. */
async function composite(ctx: Ctx, base: string, overlay: string, mask: string | undefined, feather: number, invert: boolean, run: RunCtl) {
  const b = await pathOf(ctx, base)
  const ov = await pathOf(ctx, overlay)
  const [w, h] = await imageSize(b)
  const o = out(ctx, '.png')
  if (!mask) {
    await ffmpeg(['-y', '-i', b, '-i', ov, '-filter_complex', `[1:v]scale=${w}:${h}[o];[0:v][o]overlay=0:0`, '-frames:v', '1', o.path], { signal: run.signal })
    return o
  }
  const m = await pathOf(ctx, mask)
  const blur = feather > 0 ? `,gblur=sigma=${Math.max(1, feather / 2)}` : ''
  const graph = `[1:v]scale=${w}:${h},format=rgba[o];[2:v]${maskFilter(m)},scale=${w}:${h}${invert ? ',negate' : ''}${blur}[m];[o][m]alphamerge[om];[0:v]format=rgba[b];[b][om]overlay=0:0`
  await ffmpeg(['-y', '-i', b, '-i', ov, '-i', m, '-filter_complex', graph, '-frames:v', '1', o.path], { signal: run.signal })
  return o
}

/** Applies a task's post steps to each output. */
export async function postProcess(ctx: Ctx, outputs: string[], post: Post, run: RunCtl): Promise<string[]> {
  const result: string[] = []
  for (const url of outputs) {
    let cur = url
    if (post.trim && (post.trim.start || post.trim.end)) {
      const r = await runMediaOp(ctx, { op: 'video.trim', src: cur, start: post.trim.start, end: post.trim.end }, run)
      cur = r.files[0].url!
    }
    if (post.chromakey) {
      const r = await runMediaOp(ctx, { op: 'image.chromakey', src: cur, ...post.chromakey }, run)
      cur = r.files[0].url!
    }
    if (post.fit) {
      const r = await runMediaOp(ctx, { op: 'image.fit', src: cur, ...post.fit }, run)
      cur = r.files[0].url!
    }
    if (post.audio) {
      const a = post.audio
      if (a.semitones) cur = (await runMediaOp(ctx, { op: 'audio.pitch', src: cur, semitones: a.semitones }, run)).files[0].url!
      if (a.voice && (a.voice.pitch || a.voice.intensity || a.voice.timbre || (a.voice.effect && a.voice.effect !== 'none'))) cur = (await runMediaOp(ctx, { op: 'audio.voice', src: cur, ...a.voice }, run)).files[0].url!
      if (a.loudness !== undefined) cur = (await runMediaOp(ctx, { op: 'audio.level', src: cur, lufs: a.loudness }, run)).files[0].url!
      if (a.db) cur = (await runMediaOp(ctx, { op: 'audio.volume', src: cur, db: a.db }, run)).files[0].url!
    }
    if (post.soundtrack) cur = (await runMediaOp(ctx, { op: 'video.replace-audio', src: cur, audio: post.soundtrack.src, mix: post.soundtrack.mix }, run)).files[0].url!
    if (post.composite) {
      const o = await composite(ctx, post.composite.base, cur, post.composite.mask, post.composite.feather ?? 16, !!post.composite.invert, run)
      cur = viewUrl(o.ref)
    }
    if (post.videoComposite) cur = (await runMediaOp(ctx, { op: 'video.masked', base: post.videoComposite.base, src: cur, mask: post.videoComposite.mask, feather: post.videoComposite.feather }, run)).files[0].url!
    if (post.overlay) cur = viewUrl((await composite(ctx, cur, post.overlay.src, undefined, 0, false, run)).ref)
    result.push(cur)
  }
  return result
}
