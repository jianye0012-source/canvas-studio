import { uuid } from '../platform/id'

export const MIN_CLIP = 0.5
export const MAX_VIDEO_CLIPS = 30
export const MIN_TOTAL = 60
export const TRANSITIONS = ['fade', 'fadeblack', 'fadewhite', 'dissolve'] as const
export type TransitionType = (typeof TRANSITIONS)[number]

export const SCALE_MIN = 0.05
export const SCALE_MAX = 10
export const TEXT_ANIMATIONS = ['none', 'fade', 'spring-up', 'blur-in', 'zoom-in', 'slide-left', 'slide-right', 'wipe-in', 'pulse', 'wave'] as const
export type TextAnimation = (typeof TEXT_ANIMATIONS)[number]
export type Matrix = [[number, number, number], [number, number, number]]
export interface Rect { left: number; top: number; width: number; height: number }

export interface Transition { type: TransitionType; duration: number }

export interface Clip {
  id: string
  sourceNodeId: string
  type: 'video' | 'audio'
  zIndex: number
  startTime: number
  duration: number
  sourceOffset: number
  sourceDuration: number
  width: number
  height: number
  speed?: number
  decibel?: number
  embedAudioMuted?: boolean
  /** seconds of fade in and out for an audio clip, shortened when the clip is shorter */
  fadeIn?: number
  fadeOut?: number
  linkedVideoClipId?: string
  transitionIn?: Transition
  transform?: Matrix
  maskShape?: 'circle'
}

export interface TextStyle {
  fontSize: number
  fontWeight: number
  color: string
  strokeColor: string
  strokeWidth: number
  background: string
  backgroundOpacity: number
  x: number
  y: number
  width: number
  scale?: number
  presetId?: string
  fontFamily?: string
  letterSpacing?: number
  lineHeight?: number
  radius?: number
  blur?: number
  highlight?: boolean
  highlightColor?: string
  highlightBackground?: string
}

export interface TextItem { id: string; startTime: number; endTime: number; text: string; track: number; style: TextStyle; animation?: { type: TextAnimation; duration: number } }

export interface Timeline {
  /** the picture's aspect ('9:16'), chosen by the user; unset, the cut takes the shape of its largest clip */
  ratio?: string
  /** how clips of another shape fill the picture: cover (cropped around the centre, the default) or contain (letterboxed) */
  fit?: 'cover' | 'contain'
  videoSourceNodeIds: string[]
  audioSourceNodeIds: string[]
  videoTrackCount: number
  clips: Clip[]
  totalDuration: number
  currentTime: number
  scale: number
  scrollX: number
  videoAudioVolume: number
  audioTrackVolume: number
  videoAudioMutedPerTrack: boolean[]
  videoTrackHiddenPerTrack: boolean[]
  audioTrackMutedPerTrack: boolean[]
  audioTrackHiddenPerTrack: boolean[]
  texts: TextItem[]
  subtitles: TextItem[]
  textTrackHiddenPerTrack?: boolean[]
  subtitleTrackHiddenPerTrack?: boolean[]
}

export interface Source { id: string; kind: 'video' | 'audio'; duration: number; width: number; height: number }

export const round = (v: number) => Math.round(v * 1000) / 1000

export const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`
export const speedOf = (c: Clip) => c.speed ?? 1
export const endOf = (c: { startTime: number; duration: number }) => c.startTime + c.duration
export const mainTrack = (tl: Timeline) => tl.videoTrackCount - 1
export const audioTrackOf = (tl: Timeline, c: Clip) => c.zIndex - tl.videoTrackCount
export const audioTrackCount = (tl: Timeline) => Math.max(0, ...tl.clips.filter((c) => c.type === 'audio').map((c) => audioTrackOf(tl, c) + 1))
export const mainClips = (tl: Timeline) => tl.clips.filter((c) => c.type === 'video' && c.zIndex === mainTrack(tl)).sort((a, b) => a.startTime - b.startTime)
export const dbToGain = (db: number | undefined) => (db === undefined ? 1 : db <= -60 ? 0 : 10 ** (db / 20))

export function fadesOf(tl: Timeline, c: Clip): [number, number] {
  if (c.type === 'audio') {
    const length = Math.max(0, heardUntil(tl, c) - c.startTime)
    return [Math.max(0, Math.min(c.fadeIn ?? 0, length)), Math.max(0, Math.min(c.fadeOut ?? 0, length))]
  }
  const next = tl.clips.find((x) => x.type === 'video' && x.zIndex === c.zIndex && Math.abs(x.startTime - endOf(c)) < 1e-3)
  return [(c.transitionIn?.duration ?? 0) / 2, (next?.transitionIn?.duration ?? 0) / 2]
}

/** Where a sound stops in the picture: audio reaching past the last clip is cut there, so its fade out ends there too. */
export const heardUntil = (tl: Timeline, c: Clip) => Math.min(endOf(c), videoEnd(tl))

export function emptyTimeline(): Timeline {
  return {
    videoSourceNodeIds: [], audioSourceNodeIds: [], videoTrackCount: 1, clips: [], totalDuration: MIN_TOTAL, currentTime: 0, scale: 100, scrollX: 0,
    videoAudioVolume: 1, audioTrackVolume: 1, videoAudioMutedPerTrack: [false], videoTrackHiddenPerTrack: [false],
    audioTrackMutedPerTrack: [], audioTrackHiddenPerTrack: [], texts: [], subtitles: [],
  }
}

export function videoEnd(tl: Timeline): number {
  return Math.max(0, ...tl.clips.filter((c) => c.type === 'video').map(endOf))
}

function maxTransition(left: Clip, right: Clip) {
  return Math.min(10, left.duration * 2, right.duration * 2)
}

export function compact(tl: Timeline): Timeline {
  const main = mainClips(tl)
  const shift = new Map<string, number>()
  let t = 0
  const placed = main.map((c, i) => {
    const startTime = round(t)
    shift.set(c.id, startTime - c.startTime)
    t += c.duration
    const prev = main[i - 1]
    const transitionIn = i && c.transitionIn ? { ...c.transitionIn, duration: round(Math.max(0.2, Math.min(c.transitionIn.duration, maxTransition(prev, c)))) } : undefined
    return { ...c, startTime, transitionIn }
  })
  const byId = new Map(placed.map((c) => [c.id, c]))
  const clips = tl.clips.map((c) => {
    if (byId.has(c.id)) return byId.get(c.id)!
    const moved = c.linkedVideoClipId ? shift.get(c.linkedVideoClipId) : undefined
    return moved ? { ...c, startTime: round(Math.max(0, c.startTime + moved)) } : c
  })
  const end = Math.max(0, ...clips.map(endOf), ...tl.texts.map((x) => x.endTime), ...tl.subtitles.map((x) => x.endTime))
  return { ...tl, clips, totalDuration: Math.max(MIN_TOTAL, round(end)) }
}

export function normalizeTracks(tl: Timeline): Timeline {
  const usedVideo = [...new Set(tl.clips.filter((c) => c.type === 'video' && c.zIndex !== mainTrack(tl)).map((c) => c.zIndex))].sort((a, b) => a - b)
  const usedAudio = [...new Set(tl.clips.filter((c) => c.type === 'audio').map((c) => audioTrackOf(tl, c)))].sort((a, b) => a - b)
  const count = usedVideo.length + 1
  const clips = tl.clips.map((c) => {
    if (c.type === 'audio') return { ...c, zIndex: count + usedAudio.indexOf(audioTrackOf(tl, c)) }
    return { ...c, zIndex: c.zIndex === mainTrack(tl) ? count - 1 : usedVideo.indexOf(c.zIndex) }
  })
  const fill = (list: boolean[], n: number, keep: number[]) => Array.from({ length: n }, (_, i) => list[keep[i]] ?? false)
  const videoKeep = [...usedVideo, mainTrack(tl)]
  return {
    ...tl, clips, videoTrackCount: count,
    videoAudioMutedPerTrack: fill(tl.videoAudioMutedPerTrack, count, videoKeep),
    videoTrackHiddenPerTrack: fill(tl.videoTrackHiddenPerTrack, count, videoKeep),
    audioTrackMutedPerTrack: fill(tl.audioTrackMutedPerTrack, usedAudio.length, usedAudio),
    audioTrackHiddenPerTrack: fill(tl.audioTrackHiddenPerTrack, usedAudio.length, usedAudio),
  }
}

const tidy = (tl: Timeline) => compact(normalizeTracks(tl))

function newClip(s: Source, startTime: number, zIndex: number): Clip {
  return {
    id: uuid(),
    sourceNodeId: s.id,
    type: s.kind,
    zIndex,
    startTime,
    duration: round(s.duration),
    sourceOffset: 0,
    sourceDuration: round(s.duration),
    width: s.width,
    height: s.height,
    ...(s.kind === 'audio' ? { decibel: 0 } : {}),
  }
}

function refit(c: Clip, s: Source): Clip {
  const sourceDuration = round(s.duration)
  if (s.duration <= 0 || (sourceDuration === c.sourceDuration && (c.type === 'audio' || (s.width === c.width && s.height === c.height)))) return c
  const speed = speedOf(c)
  // a clip already shorter than the minimum keeps its length instead of being pushed past the end of its source
  const least = Math.min(MIN_CLIP, c.duration)
  const sourceOffset = round(Math.min(c.sourceOffset, Math.max(0, sourceDuration - least * speed)))
  const duration = round(Math.max(least, Math.min(c.duration, (sourceDuration - sourceOffset) / speed)))
  return { ...c, sourceDuration, sourceOffset, duration, ...(c.type === 'video' ? { width: s.width, height: s.height } : {}) }
}

const BEFORE = 0.0009
const NEXT = 0.0001

/** `at`: the playhead of an open editor; a newly connected video goes in front of the clip under it instead of at the end. */
export function syncSources(tl: Timeline, sources: Source[], at?: number): Timeline {
  const byId = new Map(sources.map((s) => [s.id, s]))
  const ids = new Set(byId.keys())
  let next: Timeline = { ...tl, clips: tl.clips.filter((c) => ids.has(c.sourceNodeId)).map((c) => refit(c, byId.get(c.sourceNodeId)!)) }
  const under = at === undefined ? undefined : mainClips(next).find((c) => endOf(c) > at)
  let added = 0
  for (const s of sources) {
    const known = s.kind === 'video' ? next.videoSourceNodeIds : next.audioSourceNodeIds
    if (known.includes(s.id) || s.duration <= 0) continue
    if (s.kind === 'video') {
      if (next.clips.filter((c) => c.type === 'video').length >= MAX_VIDEO_CLIPS) continue
      const start = under ? under.startTime - BEFORE + NEXT * added++ : Math.max(0, ...mainClips(next).map(endOf))
      next = { ...next, videoSourceNodeIds: [...next.videoSourceNodeIds, s.id], clips: [...next.clips, newClip(s, start, mainTrack(next))] }
    } else {
      const track0 = next.clips.filter((c) => c.type === 'audio' && audioTrackOf(next, c) === 0)
      const at = Math.max(0, ...track0.map(endOf))
      next = { ...next, audioSourceNodeIds: [...next.audioSourceNodeIds, s.id], clips: [...next.clips, newClip(s, round(at), next.videoTrackCount)] }
    }
  }
  next = {
    ...next,
    videoSourceNodeIds: next.videoSourceNodeIds.filter((id) => ids.has(id)),
    audioSourceNodeIds: next.audioSourceNodeIds.filter((id) => ids.has(id)),
  }
  return tidy(next)
}

export function canSplit(c: Clip, t: number) {
  return t - c.startTime >= MIN_CLIP && endOf(c) - t >= MIN_CLIP
}

export function split(tl: Timeline, id: string, t: number): Timeline {
  const c = tl.clips.find((x) => x.id === id)
  if (!c || !canSplit(c, t)) return tl
  if (c.type === 'video' && tl.clips.filter((x) => x.type === 'video').length >= MAX_VIDEO_CLIPS) return tl
  const left = round(t - c.startTime)
  // the outer ends keep the fades; the new cut in the middle is a hard edge
  const a: Clip = { ...c, id: uuid(), duration: left, fadeOut: undefined }
  const b: Clip = { ...c, id: uuid(), startTime: round(t), duration: round(c.duration - left), sourceOffset: round(c.sourceOffset + left * speedOf(c)), transitionIn: undefined, fadeIn: undefined }
  const clips = tl.clips.flatMap((x) => (x.id === id ? [a, b] : [x.linkedVideoClipId === id ? { ...x, linkedVideoClipId: a.id } : x]))
  return tidy({ ...tl, clips })
}

export function canCut(c: Clip, t: number, side: 'left' | 'right') {
  const keep = side === 'left' ? endOf(c) - t : t - c.startTime
  return keep >= MIN_CLIP && keep < c.duration
}

export function cutAt(tl: Timeline, id: string, t: number, side: 'left' | 'right'): Timeline {
  const c = tl.clips.find((x) => x.id === id)
  if (!c || !canCut(c, t, side)) return tl
  const keep = side === 'left' ? endOf(c) - t : t - c.startTime
  const patchClip = side === 'left'
    ? { startTime: round(t), duration: round(keep), sourceOffset: round(c.sourceOffset + (t - c.startTime) * speedOf(c)) }
    : { duration: round(keep) }
  return tidy({ ...tl, clips: tl.clips.map((x) => (x.id === id ? { ...x, ...patchClip } : x)) })
}

export function trimEdge(tl: Timeline, id: string, edge: 'left' | 'right', time: number): Timeline {
  const c = tl.clips.find((x) => x.id === id)
  if (!c) return tl
  const speed = speedOf(c)
  let patchClip: Partial<Clip>
  if (edge === 'right') {
    const maxDur = (c.sourceDuration - c.sourceOffset) / speed
    const duration = round(Math.max(MIN_CLIP, Math.min(maxDur, time - c.startTime)))
    patchClip = { duration }
  } else {
    const end = endOf(c)
    const packed = c.type === 'video' && c.zIndex === mainTrack(tl)
    const prev = packed ? 0 : Math.max(0, ...tl.clips.filter((x) => x.id !== id && x.zIndex === c.zIndex && x.type === c.type && endOf(x) <= c.startTime + 1e-3).map(endOf))
    const earliest = Math.max(prev, c.startTime - c.sourceOffset / speed)
    const start = Math.max(earliest, Math.min(end - MIN_CLIP, time))
    patchClip = { startTime: round(start), duration: round(end - start), sourceOffset: round(c.sourceOffset + (start - c.startTime) * speed) }
  }
  const delta = edge === 'right' ? (patchClip.duration! - c.duration) : 0
  const clips = tl.clips.map((x) => {
    if (x.id === id) return { ...x, ...patchClip }
    if (delta && x.zIndex === c.zIndex && x.type === c.type && x.startTime >= endOf(c) - 1e-3) return { ...x, startTime: round(x.startTime + delta) }
    return x
  })
  return compact({ ...tl, clips })
}

function overlaps(tl: Timeline, c: Clip, start: number, zIndex: number) {
  return tl.clips.some((x) => x.id !== c.id && x.zIndex === zIndex && x.type === c.type && start < endOf(x) - 1e-3 && start + c.duration > x.startTime + 1e-3)
}

function freeStart(tl: Timeline, c: Clip, start: number, zIndex: number): number {
  const others = tl.clips.filter((x) => x.id !== c.id && x.zIndex === zIndex && x.type === c.type).sort((a, b) => a.startTime - b.startTime)
  const candidates = [Math.max(0, start), ...others.flatMap((x) => [endOf(x), x.startTime - c.duration])].filter((v) => v >= 0)
  return candidates.filter((v) => !overlaps(tl, c, v, zIndex)).sort((a, b) => Math.abs(a - start) - Math.abs(b - start))[0] ?? videoEnd(tl)
}

export function moveClip(tl: Timeline, id: string, start: number, target: { zIndex: number; insertTrack?: boolean }): Timeline {
  const c = tl.clips.find((x) => x.id === id)
  if (!c) return tl
  const main = mainTrack(tl)
  if (c.type === 'video' && c.zIndex === main && mainClips(tl).length === 1 && (target.zIndex !== main || target.insertTrack)) return tl
  let next = tl
  let zIndex = target.zIndex
  if (target.insertTrack) {
    if (c.type === 'video') {
      next = { ...tl, videoTrackCount: tl.videoTrackCount + 1, clips: tl.clips.map((x) => (x.zIndex >= zIndex ? { ...x, zIndex: x.zIndex + 1 } : x)) }
    } else {
      next = { ...tl, clips: tl.clips.map((x) => (x.type === 'audio' && x.zIndex >= zIndex ? { ...x, zIndex: x.zIndex + 1 } : x)) }
    }
  }
  const moving = next.clips.find((x) => x.id === id)!
  if (moving.type === 'video' && zIndex === mainTrack(next)) {
    const order = mainClips(next).filter((x) => x.id !== id)
    const mid = start + moving.duration / 2
    const at = order.findIndex((x) => x.startTime + x.duration / 2 > mid)
    order.splice(at < 0 ? order.length : at, 0, { ...moving, zIndex })
    let t = 0
    const pos = new Map(order.map((x) => { const p = t; t += x.duration; return [x.id, p] }))
    return tidy({ ...next, clips: next.clips.map((x) => (pos.has(x.id) ? { ...x, zIndex: mainTrack(next), startTime: pos.get(x.id)!, transitionIn: x.id === id ? undefined : x.transitionIn } : x)) })
  }
  const placed = round(freeStart(next, moving, start, zIndex))
  return tidy({ ...next, clips: next.clips.map((x) => (x.id === id ? { ...x, zIndex, startTime: placed, transitionIn: undefined } : x)) })
}

export function removeClips(tl: Timeline, ids: string[]): Timeline {
  const main = mainClips(tl)
  const keep = main.some((c) => !ids.includes(c.id)) ? ids : ids.filter((id) => id !== main[0]?.id)
  const clips = tl.clips.filter((c) => !keep.includes(c.id)).map((c) => (c.linkedVideoClipId && keep.includes(c.linkedVideoClipId) ? { ...c, linkedVideoClipId: undefined } : c))
  return tidy({ ...tl, clips })
}

export function setSpeed(tl: Timeline, id: string, speed: number): Timeline {
  const c = tl.clips.find((x) => x.id === id)
  if (!c) return tl
  const span = c.duration * speedOf(c)
  const s = Math.max(0.0625, Math.min(Math.max(1, span / MIN_CLIP), speed))
  const duration = round(span / s)
  const delta = duration - c.duration
  const clips = tl.clips.map((x) => {
    if (x.id === id) return { ...x, speed: Math.abs(s - 1) < 1e-6 ? undefined : round(s), duration }
    if (x.zIndex === c.zIndex && x.type === c.type && x.startTime >= endOf(c) - 1e-3) return { ...x, startTime: round(x.startTime + delta) }
    return x
  })
  return compact({ ...tl, clips })
}

export function patchClip(tl: Timeline, id: string, data: Partial<Clip>): Timeline {
  return compact({ ...tl, clips: tl.clips.map((c) => (c.id === id ? { ...c, ...data } : c)) })
}

export function setTransition(tl: Timeline, ids: string[], transition: Transition | undefined): Timeline {
  const first = mainClips(tl)[0]?.id
  return compact({ ...tl, clips: tl.clips.map((c) => (ids.includes(c.id) && c.id !== first ? { ...c, transitionIn: transition } : c)) })
}

export function freeAudioTrack(tl: Timeline, c: Clip): number {
  const track = Array.from({ length: audioTrackCount(tl) + 1 }, (_, i) => i).find((i) => {
    const z = tl.videoTrackCount + i
    return !tl.clips.some((x) => x.type === 'audio' && x.zIndex === z && c.startTime < endOf(x) && endOf(c) > x.startTime)
  })!
  return tl.videoTrackCount + track
}

export function detachAudio(tl: Timeline, id: string): Timeline {
  const c = tl.clips.find((x) => x.id === id)
  if (!c || c.type !== 'video' || c.embedAudioMuted) return tl
  const audio: Clip = {
    ...c, id: uuid(), type: 'audio', zIndex: freeAudioTrack(tl, c), width: 0, height: 0, decibel: c.decibel ?? 0, linkedVideoClipId: c.id,
    transitionIn: undefined, embedAudioMuted: undefined, transform: undefined, maskShape: undefined,
  }
  return tidy({ ...tl, clips: [...tl.clips.map((x) => (x.id === id ? { ...x, embedAudioMuted: true } : x)), audio] })
}

export function topVideoAt(tl: Timeline, t: number): Clip | undefined {
  return tl.clips
    .filter((c) => c.type === 'video' && !tl.videoTrackHiddenPerTrack[c.zIndex] && c.startTime <= t && t < endOf(c))
    .sort((a, b) => a.zIndex - b.zIndex)[0]
}

/** Whether clips fill the picture, cropped around the centre. */
export const covers = (tl: Pick<Timeline, 'fit'>) => tl.fit !== 'contain'
