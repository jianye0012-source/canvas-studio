import { uuid } from '../platform/id'
import { isEdit, nodeById, useReel, type EditNode } from '../canvas/store'
import { useEdit } from './editStore'
import { FPS } from './export'
import { clampScale, matrix, matrixOf } from './layout'
import {
  audioTrackOf, compact, emptyTimeline, endOf, mainClips, mainTrack, normalizeTracks, round, TEXT_ANIMATIONS, TRANSITIONS, videoEnd,
  type Clip, type TextAnimation, type TextItem, type TextStyle, type Timeline, type TransitionType,
} from './model'
import { DURATIONS } from './motion'
import { connectedSources, measured, sourceUrl, syncedTimeline } from './sources'
import { DEFAULT_STYLE, TEXT_STYLE } from './text'

type Args = Record<string, any>

function editNode(id: unknown): EditNode {
  const node = nodeById(String(id))
  if (!isEdit(node)) throw new Error(`${JSON.stringify(id)} is not a smart edit node`)
  return node
}

const num = (v: unknown, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback)
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
/** Shortest clip a cut allows: one frame, so a 0.2 s sound effect or a fade tail is not stretched into a clip. */
const LEAST = 1 / FPS

function frame(c: Clip) {
  if (!c.transform && !c.maskShape) return {}
  const [[s, , x], [, , y]] = matrixOf(c)
  return { scale: s, x: round(x), y: round(y), ...(c.maskShape ? { mask: c.maskShape } : {}) }
}

const textOf = (x: TextItem) => ({ start: x.startTime, end: x.endTime, text: x.text, track: x.track, style: x.style, ...(x.animation ? { animation: x.animation } : {}) })

export async function getTimeline(args: Args) {
  const node = editNode(args.id)
  const tl = await syncedTimeline(node)
  const name = (id: string) => nodeById(id)?.data.name ?? id
  const main = mainClips(tl)
  const overlays = tl.clips.filter((c) => c.type === 'video' && c.zIndex !== mainTrack(tl)).sort((a, b) => b.zIndex - a.zIndex || a.startTime - b.startTime)
  const media = (c: Clip) => ({
    source: c.sourceNodeId, name: name(c.sourceNodeId), in: c.sourceOffset, out: round(c.sourceOffset + c.duration * (c.speed ?? 1)),
    ...(c.speed ? { speed: c.speed } : {}), ...(c.decibel ? { volume_db: c.decibel } : {}), ...(c.embedAudioMuted ? { muted: true } : {}),
    ...(c.fadeIn ? { fade_in: c.fadeIn } : {}), ...(c.fadeOut ? { fade_out: c.fadeOut } : {}),
  })
  const link = (c: Clip) => {
    const i = main.findIndex((x) => x.id === c.linkedVideoClipId)
    const j = overlays.findIndex((x) => x.id === c.linkedVideoClipId)
    return i >= 0 ? { video_clip: i } : j >= 0 ? { overlay_clip: j } : {}
  }
  return {
    sources: (await connectedSources(node)).map((s) => ({ ...s, name: name(s.id), duration: round(s.duration) })),
    clips: main.map((c) => ({ ...media(c), start: c.startTime, end: round(endOf(c)), transition: c.transitionIn, ...frame(c) })),
    overlays: overlays.map((c) => ({ ...media(c), start: c.startTime, end: round(endOf(c)), track: mainTrack(tl) - c.zIndex, ...frame(c) })),
    audio: tl.clips.filter((c) => c.type === 'audio').map((c) => ({ ...media(c), start: c.startTime, end: round(endOf(c)), track: audioTrackOf(tl, c), ...link(c) })),
    subtitles: tl.subtitles.map(textOf),
    texts: tl.texts.map(textOf),
    duration: round(videoEnd(tl)),
    total_duration: round(videoEnd(tl)),
    note: 'total_duration is the length of the exported file; clips play back to back and a transition is blended across the cut, so it does not shorten the cut',
  }
}

async function sourceOf(id: unknown, kinds: string[]) {
  const node = nodeById(String(id))
  const url = node && kinds.includes(node.type!) ? sourceUrl(node.id) : null
  if (!node || !url) throw new Error(`source ${JSON.stringify(id)} is not a ${kinds.join(' or ')} node with a result`)
  return { node, meta: await measured(node) }
}

async function clipOf(raw: Args, type: Clip['type'], zIndex: number, startTime: number): Promise<Clip> {
  const { node: src, meta } = await sourceOf(raw.source, type === 'video' ? ['video'] : ['audio', 'video'])
  const speed = clamp(num(raw.speed, 1), 0.25, 4)
  const fade = (key: 'fadeIn' | 'fadeOut', v: unknown) => (type === 'audio' && num(v) > 0 ? { [key]: round(num(v)) } : {})
  if (num(raw.in) >= meta.duration) throw new Error(`in ${raw.in} is past the end of "${src.data.name}", which is ${round(meta.duration)} s long`)
  const start = clamp(num(raw.in), 0, meta.duration - LEAST)
  const end = Math.max(start + LEAST, Math.min(meta.duration, num(raw.out, meta.duration)))
  return {
    id: uuid(), sourceNodeId: src.id, type, zIndex, startTime: round(Math.max(0, startTime)), duration: round((end - start) / speed), sourceOffset: round(start), sourceDuration: round(meta.duration),
    width: type === 'video' ? meta.width : 0, height: type === 'video' ? meta.height : 0,
    ...(speed !== 1 ? { speed } : {}),
    ...(raw.volume_db !== undefined || type === 'audio' ? { decibel: clamp(num(raw.volume_db), -60, 20) } : {}),
    ...fade('fadeIn', raw.fade_in), ...fade('fadeOut', raw.fade_out),
    ...(type === 'video' && raw.muted ? { embedAudioMuted: true } : {}),
    ...(type === 'video' && (raw.scale !== undefined || raw.x !== undefined || raw.y !== undefined) ? { transform: matrix(clampScale(num(raw.scale, 1)), num(raw.x), num(raw.y)) } : {}),
    ...(type === 'video' && raw.mask === 'circle' ? { maskShape: 'circle' as const } : {}),
  }
}

export function textItems(list: unknown, style: TextStyle): TextItem[] {
  return (Array.isArray(list) ? list : []).filter((x) => String(x?.text ?? '').trim()).map((x) => {
    const type = TEXT_ANIMATIONS.includes(x.animation?.type) && x.animation.type !== 'none' ? x.animation.type as TextAnimation : undefined
    return {
      id: uuid(),
      startTime: round(Math.max(0, num(x.start))),
      endTime: round(Math.max(num(x.start) + 0.1, num(x.end, num(x.start) + 2))),
      text: String(x.text),
      track: Math.max(0, Math.round(num(x.track))),
      style: { ...style, ...(x.style && typeof x.style === 'object' ? x.style : {}), ...(x.y !== undefined ? { y: clamp(num(x.y), 0, 100) } : {}) },
      ...(type ? { animation: { type, duration: Math.max(0.1, num(x.animation.duration, DURATIONS[type])) } } : {}),
    }
  })
}

export async function editTimeline(args: Args) {
  const node = editNode(args.id)
  const { link, edges, patch } = useReel.getState()
  const linked = new Set(edges.filter((e) => e.target === node.id).map((e) => e.source))
  const base = { ...emptyTimeline(), ...node.data.timeline }
  const given = Array.isArray(args.overlays) ? args.overlays as Args[] : null
  const count = (given ? Math.max(0, ...given.map((o) => Math.max(1, Math.round(num(o.track, 1))))) : base.videoTrackCount - 1) + 1
  const main = count - 1
  const mains: Clip[] = []
  let at = 0
  for (const raw of Array.isArray(args.clips) ? args.clips : []) {
    const clip = await clipOf(raw, 'video', main, at)
    const type = TRANSITIONS.includes(raw.transition?.type) ? raw.transition.type as TransitionType : undefined
    mains.push(type && mains.length ? { ...clip, transitionIn: { type, duration: num(raw.transition.duration, 1) } } : clip)
    at += clip.duration
  }
  if (!mains.length) throw new Error('clips must list at least one video clip')
  const overlays: Clip[] = given
    ? await Promise.all(given.map((raw) => clipOf(raw, 'video', main - Math.max(1, Math.round(num(raw.track, 1))), num(raw.start))))
    : base.clips.filter((c) => c.type === 'video' && c.zIndex !== mainTrack(base))
  const audio: Clip[] = []
  if (Array.isArray(args.audio)) {
    for (const raw of args.audio) {
      const clip = await clipOf(raw, 'audio', count + Math.max(0, Math.round(num(raw.track))), num(raw.start))
      const owner = raw.video_clip !== undefined ? mains[num(raw.video_clip, -1)] : raw.overlay_clip !== undefined ? overlays[num(raw.overlay_clip, -1)] : undefined
      if (owner) clip.linkedVideoClipId = owner.id
      while (audio.some((c) => c.zIndex === clip.zIndex && clip.startTime < endOf(c) && endOf(clip) > c.startTime)) clip.zIndex++
      audio.push(clip)
    }
  } else {
    audio.push(...base.clips.filter((c) => c.type === 'audio').map((c) => ({ ...c, zIndex: count + audioTrackOf(base, c), linkedVideoClipId: undefined })))
  }
  const clips = [...mains, ...overlays, ...audio]
  for (const id of new Set(clips.map((c) => c.sourceNodeId))) if (!linked.has(id)) link(id, node.id)
  const sources = (kind: string) => [...new Set([...clips.map((c) => c.sourceNodeId), ...linked])].filter((id) => nodeById(id)?.type === kind)
  const tl: Timeline = compact(normalizeTracks({
    ...base, clips, videoTrackCount: count,
    videoSourceNodeIds: sources('video'),
    audioSourceNodeIds: sources('audio'),
    subtitles: Array.isArray(args.subtitles) ? textItems(args.subtitles, DEFAULT_STYLE) : base.subtitles,
    texts: Array.isArray(args.texts) ? textItems(args.texts, TEXT_STYLE) : base.texts,
  }))
  if (useEdit.getState().nodeId === node.id) useEdit.getState().commit(tl)
  else patch(node.id, { timeline: tl })
  return {
    id: node.id,
    clips: mainClips(tl).length,
    overlays: tl.clips.filter((c) => c.type === 'video' && c.zIndex !== mainTrack(tl)).length,
    audio_tracks: Math.max(0, ...tl.clips.filter((c) => c.type === 'audio').map((c) => audioTrackOf(tl, c) + 1)),
    duration: round(videoEnd(tl)),
  }
}
