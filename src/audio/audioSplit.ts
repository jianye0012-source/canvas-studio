import { uploadFile } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import { shortId } from '../platform/id'
import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import splitPrompt from './prompts/split.md?raw'
import { rightOf } from '../canvas/placement'
import { nodeById, useReel, type ReelNode } from '../canvas/store'
import { label, named } from '../canvas/derive'

const WIN = 0.05
const MIN_GAP = 0.3
const MIN_SEG = 2
const MAX_SEG = 10
const TARGET = 6
const MAX_SEGMENTS = 24

type Segment = [number, number]

interface Analysis { buffer: AudioBuffer; duration: number; rms: number[]; gaps: number[]; beats: number[] }

export const RMS_STEP = WIN

export async function analyse(src: string): Promise<Analysis> {
  const ctx = new OfflineAudioContext(1, 1, 44100)
  const buffer = await ctx.decodeAudioData(await (await fetch(src)).arrayBuffer())
  const step = Math.round(buffer.sampleRate * WIN)
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c))
  const rms: number[] = []
  for (let i = 0; i + step <= buffer.length; i += step) {
    let sum = 0
    for (const data of channels) for (let j = i; j < i + step; j++) sum += data[j] * data[j]
    rms.push(Math.sqrt(sum / (step * channels.length)))
  }
  const sorted = [...rms].sort((a, b) => a - b)
  const floor = Math.max(sorted[Math.floor(sorted.length * 0.1)] * 2, sorted[Math.floor(sorted.length * 0.9)] * 0.08)
  const gaps: number[] = []
  let run = 0
  rms.forEach((v, i) => {
    if (v < floor) run++
    else {
      if (run * WIN >= MIN_GAP && i - run > 0) gaps.push((i - run / 2) * WIN)
      run = 0
    }
  })
  const flux = rms.map((v, i) => Math.max(0, v - (rms[i - 1] ?? v)))
  const mean = flux.reduce((a, b) => a + b, 0) / Math.max(1, flux.length)
  const beats = flux.flatMap((v, i) => (v > mean * 3 && v >= (flux[i - 1] ?? 0) && v >= (flux[i + 1] ?? 0) ? [i * WIN] : []))
  return { buffer, duration: buffer.duration, rms, gaps, beats }
}

const near = (points: number[], t: number) => points.reduce((best, p) => (Math.abs(p - t) < Math.abs(best - t) ? p : best), t)

function smartCuts({ duration, gaps, beats }: Analysis): Segment[] {
  const cuts = [0, ...gaps, duration]
  const filled = cuts.slice(1).flatMap((end, i) => {
    const start = cuts[i]
    const n = end - start > MAX_SEG ? Math.round((end - start) / TARGET) : 1
    return [...Array.from({ length: n - 1 }, (_, k) => near(beats, start + ((k + 1) * (end - start)) / n)), end]
  })
  const bounds = [0]
  for (const t of filled) if (t - bounds[bounds.length - 1] >= MIN_SEG) bounds.push(t)
  if (duration - bounds[bounds.length - 1] < MIN_SEG && bounds.length > 1) bounds.pop()
  bounds.push(duration)
  const segments = bounds.slice(1).map((end, i): Segment => [bounds[i], end])
  while (segments.length > MAX_SEGMENTS) {
    const len = (i: number) => segments[i][1] - segments[i][0]
    const i = segments.reduce((best, _, j) => (len(j) < len(best) ? j : best), 0)
    const j = i === 0 || (i < segments.length - 1 && len(i + 1) < len(i - 1)) ? i + 1 : i - 1
    const [a, b] = [Math.min(i, j), Math.max(i, j)]
    segments.splice(a, 2, [segments[a][0], segments[b][1]])
  }
  return segments
}

function wav(buffer: AudioBuffer, [start, end]: Segment): Blob {
  const rate = buffer.sampleRate
  const channels = buffer.numberOfChannels
  const from = Math.floor(start * rate)
  const frames = Math.min(buffer.length, Math.ceil(end * rate)) - from
  const bytes = frames * channels * 2
  const view = new DataView(new ArrayBuffer(44 + bytes))
  const text = (at: number, s: string) => Array.from(s, (c, i) => view.setUint8(at + i, c.charCodeAt(0)))
  text(0, 'RIFF')
  view.setUint32(4, 36 + bytes, true)
  text(8, 'WAVEfmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, channels, true)
  view.setUint32(24, rate, true)
  view.setUint32(28, rate * channels * 2, true)
  view.setUint16(32, channels * 2, true)
  view.setUint16(34, 16, true)
  text(36, 'data')
  view.setUint32(40, bytes, true)
  const data = Array.from({ length: channels }, (_, c) => buffer.getChannelData(c))
  for (let i = 0; i < frames; i++) for (let c = 0; c < channels; c++) view.setInt16(44 + (i * channels + c) * 2, Math.max(-1, Math.min(1, data[c][from + i])) * 0x7fff, true)
  return new Blob([view], { type: 'audio/wav' })
}

function splitNode(source: ReelNode): [string, string] {
  const { addNode, link } = useReel.getState()
  const job = `agent-${shortId()}`
  const id = addNode('audio', rightOf(source), { ...named(label('split.nodeOf', source.data.name)), clips: true, job: { id: job, started: Date.now(), result: '' } })
  link(source.id, id)
  return [id, job]
}

async function cut(source: ReelNode, a: Analysis, segments: Segment[], [id, job]: [string, string]) {
  const outputs: string[] = []
  for (const [i, s] of segments.entries()) outputs.push(await uploadFile(wav(a.buffer, s), `${source.data.name}-${i + 1}.wav`))
  if (nodeById(id)?.data.job?.id === job) useReel.getState().patch(id, { outputs, current: 0, job: null, error: '' })
}

export async function smartSplit(node: ReelNode, src: string) {
  const target = splitNode(node)
  try {
    const a = await analyse(src)
    await cut(node, a, smartCuts(a), target)
  } catch (e) {
    if (nodeById(target[0])?.data.job?.id === target[1]) useReel.getState().patch(target[0], { job: null, error: e instanceof Error ? e.message : String(e) })
  }
}

export const SPLIT_SYSTEM = fill(splitPrompt)

export async function customSplit(node: ReelNode, src: string, instruction: string) {
  const a = await analyse(src)
  const perSecond = Math.round(1 / WIN)
  const peak = Math.max(...a.rms, 1e-6)
  const levels = Array.from({ length: Math.ceil(a.rms.length / perSecond) }, (_, s) => Math.min(9, Math.round((Math.max(...a.rms.slice(s * perSecond, (s + 1) * perSecond)) / peak) * 9))).join('')
  const summary = [
    `Duration: ${a.duration.toFixed(2)}s.`,
    `Loudness per second (0 silent to 9 loudest): ${levels}`,
    `Pauses at: ${a.gaps.map((g) => g.toFixed(2)).join(', ') || 'none'}.`,
    `Suggested cuts by pauses and beats: ${smartCuts(a).map(([s, e]) => `${s.toFixed(2)}-${e.toFixed(2)}`).join(', ')}.`,
    `Instruction: ${instruction}`,
  ].join('\n')
  const reply = await ask(summary, SPLIT_SYSTEM)
  const json = JSON.parse(reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1)) as { segments: Segment[] }
  const segments = json.segments.map(([s, e]): Segment => [Math.max(0, s), Math.min(a.duration, e)]).filter(([s, e]) => e - s > 0.05)
  if (!segments.length) throw new Error(t('media.split.none'))
  await cut(node, a, segments, splitNode(node))
}
