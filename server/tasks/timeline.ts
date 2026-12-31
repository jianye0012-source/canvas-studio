import { rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

import type { RunCtl } from '../channels/protocol'
import { ffmpeg } from '../media'
import { isVideo } from '../files'

/** The edit the timeline sends: clips on numbered tracks, sounds, and text drawn as PNG overlays. */
export interface TimelineSpec {
  width: number
  height: number
  fps?: number
  duration?: number
  format?: 'mp4' | 'webm'
  video?: VisualSpec[]
  audio?: SoundSpec[]
  overlays?: OverlaySpec[]
}
export interface VisualSpec {
  src: string
  type?: 'video' | 'image'
  start: number
  duration: number
  offset?: number
  speed?: number
  track?: number
  fit?: 'cover' | 'contain'
  transform?: number[][]
  maskShape?: string
  muted?: boolean
  volume?: number
  transition?: { type?: string; duration?: number } | null
  fadeIn?: number
  fadeOut?: number
}
export interface SoundSpec { src: string; start: number; duration: number; offset?: number; speed?: number; volume?: number; fadeIn?: number; fadeOut?: number }
export interface OverlaySpec { image: string; x: number; y: number; start: number; duration: number; animation?: string }

const r3 = (n: number) => Math.max(0, Math.round(n * 1000) / 1000)

/** atempo takes 0.5..2 per filter: chain them for other speeds. */
export function atempo(speed: number): string {
  const parts: string[] = []
  let s = speed
  while (s > 2) { parts.push('atempo=2'); s /= 2 }
  while (s < 0.5) { parts.push('atempo=0.5'); s /= 0.5 }
  parts.push(`atempo=${s.toFixed(4)}`)
  return parts.join(',')
}

/** Renders the edit with one ffmpeg filter graph: black base, each clip overlaid in its time range and track order, sounds mixed. */
export async function renderTimeline(spec: TimelineSpec, resolve: (src: string) => string, out: string, run: RunCtl) {
  const W = Math.max(2, Math.floor(spec.width / 2) * 2)
  const H = Math.max(2, Math.floor(spec.height / 2) * 2)
  const fps = spec.fps ?? 30
  const clips = (spec.video ?? []).filter((c) => c.duration > 0)
  const overlays = (spec.overlays ?? []).filter((o) => o.duration > 0)
  const total = spec.duration || Math.max(0, ...clips.map((c) => c.start + c.duration), ...overlays.map((o) => o.start + o.duration))
  if (!(total > 0)) throw new Error('时间轴是空的')
  const args: string[] = ['-y']
  const filters: string[] = [`color=c=black:s=${W}x${H}:r=${fps}:d=${r3(total)},format=yuva420p[base0]`]
  const sounds: string[] = []
  let input = 0
  let base = 'base0'

  // main-track transitions: the incoming clip starts half a transition early and fades in over the outgoing one
  const byTrack = new Map<number, VisualSpec[]>()
  for (const c of clips) {
    const t = c.track ?? 0
    if (!byTrack.has(t)) byTrack.set(t, [])
    byTrack.get(t)!.push(c)
  }
  const ordered = [...byTrack.entries()].sort((a, b) => a[0] - b[0])
  let n = 0
  for (const [, lane] of ordered) {
    lane.sort((a, b) => a.start - b.start)
    for (const [i, c] of lane.entries()) {
      const prev = i > 0 && Math.abs(lane[i - 1].start + lane[i - 1].duration - c.start) < 1e-3 ? lane[i - 1] : null
      const next = lane[i + 1] && Math.abs(c.start + c.duration - lane[i + 1].start) < 1e-3 ? lane[i + 1] : null
      const tin = prev ? (c.transition?.duration ?? 0) : 0
      const tout = next ? (next.transition?.duration ?? 0) : 0
      const kind = c.transition?.type ?? 'fade'
      const dip = kind === 'black' || kind === 'white'
      // a dip to a colour cuts in the middle; a crossfade overlaps the two clips
      const lead = dip ? 0 : tin / 2
      const tail = dip ? 0 : tout / 2
      const from = Math.max(0, c.start - lead)
      const to = Math.min(total, c.start + c.duration + tail)
      const len = to - from
      if (len <= 0) continue
      const speed = c.speed && c.speed > 0 ? c.speed : 1
      const path = resolve(c.src)
      const still = c.type === 'image' || !isVideo(path)
      if (still) args.push('-loop', '1', '-framerate', String(fps), '-t', String(r3(len)), '-i', path)
      else args.push('-ss', String(r3(Math.max(0, (c.offset ?? 0) - lead * speed))), '-t', String(r3(len * speed)), '-i', path)
      const idx = input++
      const v: string[] = []
      v.push(still ? 'setpts=PTS-STARTPTS' : `setpts=(PTS-STARTPTS)/${speed}`)
      v.push(`fps=${fps}`)
      const s = c.transform ? Number(c.transform[0][0]) || 1 : 1
      const fitW = Math.max(2, Math.round(W * s / 2) * 2)
      const fitH = Math.max(2, Math.round(H * s / 2) * 2)
      if (c.fit === 'cover') v.push(`scale=${fitW}:${fitH}:force_original_aspect_ratio=increase`, `crop=${fitW}:${fitH}`)
      else v.push(`scale=${fitW}:${fitH}:force_original_aspect_ratio=decrease`)
      v.push('format=yuva420p')
      if (c.maskShape === 'circle') v.push("geq=lum='p(X,Y)':cb='p(X,Y)':cr='p(X,Y)':a='if(lte(hypot(X-W/2,Y-H/2),min(W,H)/2),255,0)'")
      const fadeIn = tin && !dip ? tin : c.fadeIn ?? 0
      const fadeOut = tout && !dip ? 0 : c.fadeOut ?? 0
      if (fadeIn > 0) v.push(`fade=t=in:st=0:d=${r3(fadeIn)}:alpha=1`)
      if (fadeOut > 0) v.push(`fade=t=out:st=${r3(Math.max(0, len - fadeOut))}:d=${r3(fadeOut)}:alpha=1`)
      if (dip && tin) v.push(`fade=t=in:st=0:d=${r3(tin / 2)}:color=${kind}`)
      if (dip && tout) v.push(`fade=t=out:st=${r3(Math.max(0, len - tout / 2))}:d=${r3(tout / 2)}:color=${(next?.transition?.type ?? 'black')}`)
      v.push(`setpts=PTS+${r3(from)}/TB`)
      const label = `v${n}`
      filters.push(`[${idx}:v]${v.join(',')}[${label}]`)
      const tx = c.transform ? Number(c.transform[0][2]) || 0 : 0
      const ty = c.transform ? Number(c.transform[1][2]) || 0 : 0
      const x = c.transform ? `(${W}-${fitW})/2*${s}+${tx}` : '(W-w)/2'
      const y = c.transform ? `(${H}-${fitH})/2*${s}+${ty}` : '(H-h)/2'
      const nextBase = `base${n + 1}`
      filters.push(`[${base}][${label}]overlay=x='${x}':y='${y}':eof_action=pass:enable='between(t,${r3(from)},${r3(to)})'[${nextBase}]`)
      base = nextBase
      n++
      if (!still && !c.muted && (c.volume ?? 1) > 0) sounds.push(soundFilter(idx, r3(c.start), r3(c.duration), speed, c.volume ?? 1, lead * speed, sounds.length))
    }
  }
  for (const o of overlays) {
    args.push('-loop', '1', '-framerate', String(fps), '-t', String(r3(o.duration)), '-i', resolve(o.image))
    const idx = input++
    const label = `o${idx}`
    const anim = o.animation ? `,fade=t=in:st=0:d=${r3(Math.min(0.4, o.duration / 3))}:alpha=1,fade=t=out:st=${r3(Math.max(0, o.duration - Math.min(0.4, o.duration / 3)))}:d=${r3(Math.min(0.4, o.duration / 3))}:alpha=1` : ''
    filters.push(`[${idx}:v]format=yuva420p${anim},setpts=PTS-STARTPTS+${r3(o.start)}/TB[${label}]`)
    const nextBase = `base${n + 1}`
    filters.push(`[${base}][${label}]overlay=x=${Math.round(o.x)}:y=${Math.round(o.y)}:eof_action=pass:enable='between(t,${r3(o.start)},${r3(o.start + o.duration)})'[${nextBase}]`)
    base = nextBase
    n++
  }
  filters.push(`[${base}]format=yuv420p,trim=duration=${r3(total)}[vout]`)
  for (const a of spec.audio ?? []) {
    if (a.duration <= 0 || (a.volume ?? 1) <= 0) continue
    const speed = a.speed && a.speed > 0 ? a.speed : 1
    args.push('-ss', String(r3(a.offset ?? 0)), '-t', String(r3(a.duration * speed)), '-i', resolve(a.src))
    sounds.push(soundFilter(input++, r3(a.start), r3(a.duration), speed, a.volume ?? 1, 0, sounds.length, a.fadeIn ?? 0, a.fadeOut ?? 0))
  }
  let audioMap: string[] = []
  if (sounds.length) {
    filters.push(...sounds)
    const labels = sounds.map((_, i) => `[a${i}]`).join('')
    filters.push(`${labels}amix=inputs=${sounds.length}:normalize=0:dropout_transition=0,apad,atrim=duration=${r3(total)}[aout]`)
    audioMap = ['-map', '[aout]']
  }
  const webm = spec.format === 'webm'
  const graph = filters.join(';')
  const script = filterScript(graph)
  let scriptFile: string | null = null
  if (script) {
    scriptFile = join(dirname(out), `filters-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.txt`)
    writeFileSync(scriptFile, script)
    args.push('-filter_complex_script', scriptFile, '-map', '[vout]', ...audioMap, '-r', String(fps))
  } else args.push('-filter_complex', graph, '-map', '[vout]', ...audioMap, '-r', String(fps))
  if (webm) args.push('-c:v', 'libvpx-vp9', '-crf', '32', '-b:v', '0', '-deadline', 'realtime', '-cpu-used', '8', '-row-mt', '1', ...(audioMap.length ? ['-c:a', 'libopus'] : []))
  else args.push('-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', ...(audioMap.length ? ['-c:a', 'aac', '-b:a', '192k'] : []))
  args.push('-t', String(r3(total)), out)
  run.progress(0.05, '渲染中')
  try {
    await ffmpeg(args, { signal: run.signal })
  } finally {
    if (scriptFile) rmSync(scriptFile, { force: true })
  }
}

/** Windows limits one command line to 32767 characters; a busy timeline's filter graph passes that easily. */
export const INLINE_FILTER_MAX = 30000

/** The graph to write into a script file instead of the command line, or null when it is short enough. */
export const filterScript = (graph: string) => (graph.length > INLINE_FILTER_MAX ? graph : null)

function soundFilter(idx: number, start: number, duration: number, speed: number, volume: number, skip: number, n: number, fadeIn = 0, fadeOut = 0) {
  const parts = [`[${idx}:a]asetpts=PTS-STARTPTS`]
  if (skip > 0) parts.push(`atrim=start=${r3(skip)}`, 'asetpts=PTS-STARTPTS')
  if (speed !== 1) parts.push(atempo(speed))
  parts.push(`atrim=duration=${duration}`, `volume=${volume.toFixed(4)}`)
  // fades are counted in the clip's own seconds, after any speed change and cut, and never longer than the clip
  const fadeInS = Math.min(Math.max(0, fadeIn), duration)
  const fadeOutS = Math.min(Math.max(0, fadeOut), duration)
  if (fadeInS > 0) parts.push(`afade=t=in:st=0:d=${r3(fadeInS)}`)
  if (fadeOutS > 0) parts.push(`afade=t=out:st=${r3(Math.max(0, duration - fadeOutS))}:d=${r3(fadeOutS)}`)
  parts.push('aresample=48000', 'aformat=channel_layouts=stereo', `adelay=${Math.round(start * 1000)}:all=1`)
  return `${parts.join(',')}[a${n}]`
}
