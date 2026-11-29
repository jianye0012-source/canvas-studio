import { uploadFile } from '../../platform/gateway/api'
import { ask } from '../../platform/llm'
import { lang } from '../../platform/i18n'
import { forInterface } from '../../platform/simplified'
import { BASE } from '../../canvas/layout'
import { canvasBlob, openVideo, seek, uploadCanvas } from '../../platform/media'
import { fill } from '../../platform/prompt'
import { rightOf } from '../../canvas/placement'
import { parseScript, SCRIPT_SYSTEM } from '../../script/script'
import { nodeById, useReel, type ReelNode } from '../../canvas/store'
import { clock } from '../../timeline/model'
import request from './prompts/breakdown.md?raw'
import spoken from './prompts/breakdown-speech.md?raw'
import { transcribeVideo } from '../../audio/transcribe'

export type Dimension = 'storyboard' | 'camera' | 'music' | 'style'

const STEP = 0.25
const THUMB_W = 64
const THUMB_H = 36
const CUT = 22
const MIN_SHOT = 0.8
const MAX_SHOTS = 24
const SHEET_W = 384
const SHEET_COLS = 4
const LONG_SHOT = 3
const BREAK = String.fromCharCode(10, 10)
const SEVERAL_UP_TO = 8
const PARTS = [1 / 6, 1 / 2, 5 / 6]

export async function detectShots(src: string): Promise<{ video: HTMLVideoElement; shots: { start: number; end: number }[] }> {
  const video = await openVideo(src, 'data')
  const c = document.createElement('canvas')
  c.width = THUMB_W
  c.height = THUMB_H
  const g = c.getContext('2d', { willReadFrequently: true })!
  const cuts = [0]
  let prev: Uint8ClampedArray | null = null
  for (let t = 0; t < video.duration; t += STEP) {
    await seek(video, t)
    g.drawImage(video, 0, 0, THUMB_W, THUMB_H)
    const data = g.getImageData(0, 0, THUMB_W, THUMB_H).data
    if (prev) {
      let diff = 0
      for (let i = 0; i < data.length; i += 4) diff += Math.abs(data[i] - prev[i]) + Math.abs(data[i + 1] - prev[i + 1]) + Math.abs(data[i + 2] - prev[i + 2])
      if (diff / (THUMB_W * THUMB_H * 3) > CUT && t - cuts[cuts.length - 1] >= MIN_SHOT) cuts.push(t)
    }
    prev = data
  }
  const bounds = [...cuts, video.duration]
  const shots = bounds.slice(0, -1).map((start, i) => ({ start, end: bounds[i + 1] }))
  while (shots.length > MAX_SHOTS) {
    const i = shots.reduce((best, s, j) => (j && s.end - s.start < shots[best].end - shots[best].start ? j : best), 1)
    shots[i - 1] = { start: shots[i - 1].start, end: shots[i].end }
    shots.splice(i, 1)
  }
  return { video, shots }
}

export async function frameAt(video: HTMLVideoElement, t: number, width: number): Promise<HTMLCanvasElement> {
  await seek(video, t)
  const c = document.createElement('canvas')
  c.width = width
  c.height = Math.round(width * video.videoHeight / Math.max(1, video.videoWidth))
  c.getContext('2d')!.drawImage(video, 0, 0, c.width, c.height)
  return c
}

/** The label of a shot's frame on the contact sheet; `part` marks one of several frames of a longer shot (a, b, c). */
export const frameLabel = (i: number, s: { start: number; end: number }, part = '') => `${i + 1}${part}  ${clock(s.start)}-${clock(s.end)}`

export async function sheet(frames: HTMLCanvasElement[], labels: string[]): Promise<Blob> {
  const h = frames[0].height * (SHEET_W / frames[0].width)
  const rows = Math.ceil(frames.length / SHEET_COLS)
  const c = document.createElement('canvas')
  c.width = SHEET_W * SHEET_COLS
  c.height = Math.round(h * rows)
  const g = c.getContext('2d')!
  g.fillStyle = '#000'
  g.fillRect(0, 0, c.width, c.height)
  g.font = 'bold 22px sans-serif'
  frames.forEach((f, i) => {
    const x = (i % SHEET_COLS) * SHEET_W
    const y = Math.floor(i / SHEET_COLS) * h
    g.drawImage(f, x, y, SHEET_W, h)
    const label = labels[i]
    g.fillStyle = 'rgba(0,0,0,0.7)'
    g.fillRect(x, y, g.measureText(label).width + 16, 32)
    g.fillStyle = '#fff'
    g.fillText(label, x + 8, y + 24)
  })
  return canvasBlob(c)
}

const FOCUS: Record<Dimension, string> = {
  storyboard: 'what happens in each shot, shot size and composition',
  camera: 'camera movement and on-screen motion in each shot, judged from the frame and the shot length',
  music: 'the likely sound design and music for each shot and for the whole film, written in each shot\'s audio field',
  style: 'the overall visual style, colour grade and lighting, written into visual_style and each shot\'s lighting',
}

const ALL: Dimension[] = ['storyboard', 'camera', 'music', 'style']

export function shotRequest(shots: { start: number; end: number }[], dims: Dimension[], note: string) {
  const timing = shots.map((s, i) => `${i + 1}: ${s.start.toFixed(1)}s-${s.end.toFixed(1)}s (${(s.end - s.start).toFixed(1)}s)`).join('\n')
  const focus = dims.map((d) => FOCUS[d]).join('; ')
  return [fill(request, { count: shots.length, timing, focus }), note].filter(Boolean).join('\n\n')
}

async function analyse(src: string, dims: Dimension[], onStage: (stage: 'detect' | 'frames' | 'analyse') => void, system = SCRIPT_SYSTEM, note = '', job = '') {
  onStage('detect')
  const { video, shots } = await detectShots(src)
  onStage('frames')
  // the speech is written down while the frames are taken; a clip without speech, or an instance without the model, gives none
  const heard = transcribeVideo(src).catch(() => '')
  const big: string[] = []
  const small: HTMLCanvasElement[] = []
  const labels: string[] = []
  const several = shots.length <= SEVERAL_UP_TO
  for (const [i, s] of shots.entries()) {
    const mid = (s.start + s.end) / 2
    // one middle frame misses what else happens in a long shot
    const at = several && s.end - s.start >= LONG_SHOT ? PARTS.map((p) => s.start + (s.end - s.start) * p) : [mid]
    for (const [j, time] of at.entries()) {
      small.push(await frameAt(video, time, SHEET_W))
      labels.push(frameLabel(i, s, at.length > 1 ? 'abc'[j] : ''))
    }
    big.push(await uploadCanvas(await frameAt(video, mid, 1024), `breakdown-${i + 1}.png`))
  }
  const contact = await uploadFile(await sheet(small, labels), 'breakdown-sheet.png')
  onStage('analyse')
  const speech = await heard
  const said = speech ? fill(spoken, { speech }) : ''
  return { raw: forInterface(await ask(shotRequest(shots, dims, [note, said].filter(Boolean).join(BREAK)), system, [contact], job), lang), big, video }
}

/** `job`: the node's job id, under which the server keeps the final request running if the page goes away. */
export const shotListFrom = (src: string, system: string, note: string, job = '') => analyse(src, ALL, () => {}, system, note, job).then((r) => r.raw)

export async function breakdown(node: ReelNode, src: string, dims: Dimension[], onStage: (stage: 'detect' | 'frames' | 'analyse') => void): Promise<string> {
  const { raw, big, video } = await analyse(src, dims, onStage)
  const script = parseScript(raw)
  const { addNode, link } = useReel.getState()
  const at = rightOf(node, BASE, BASE)
  const frames = addNode('image', { x: at.x, y: at.y }, { name: `${node.data.name} · keyframes`, outputs: big, aspect: video.videoWidth / Math.max(1, video.videoHeight) })
  link(node.id, frames)
  const id = addNode('script', rightOf(nodeById(frames)!), { name: script.title || `${node.data.name} · breakdown`, script })
  link(frames, id)
  return id
}
