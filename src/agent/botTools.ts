import { detectShots, frameAt, frameLabel, sheet } from '../tools/video/breakdown'
import { openVideo, uploadCanvas } from '../platform/media'
import { placeNode } from '../canvas/placement'
import { currentOutput, isEdit, nodeById, useReel, type ReelNode } from '../canvas/store'
import { textItems } from '../timeline/agent'
import { useEdit } from '../timeline/editStore'
import { compact, mainClips, setTransition, TRANSITIONS, type Timeline, type TransitionType } from '../timeline/model'
import { syncedTimeline } from '../timeline/sources'
import { DEFAULT_STYLE } from '../timeline/text'

type Args = Record<string, any>

const FRAME_SHEET_W = 384

function videoNode(id: unknown): { node: ReelNode; src: string } {
  const node = nodeById(String(id))
  const src = node && currentOutput(node)
  if (!node || node.type !== 'video' || !src) throw new Error(`${JSON.stringify(id)} is not a video node with a result`)
  return { node, src }
}

const round = (v: number) => Math.round(v * 100) / 100

const base64 = (blob: Blob) => new Promise<string>((resolve) => {
  const reader = new FileReader()
  reader.onload = () => resolve((reader.result as string).split(',')[1])
  reader.readAsDataURL(blob)
})

export async function analyzeVideo(args: Args) {
  const { src } = videoNode(args.id)
  const { video, shots } = await detectShots(src)
  const frames = []
  for (const s of shots) frames.push(await frameAt(video, (s.start + s.end) / 2, FRAME_SHEET_W))
  return {
    duration: round(video.duration), width: video.videoWidth, height: video.videoHeight,
    shots: shots.map((s, i) => ({ shot: i + 1, start: round(s.start), end: round(s.end) })),
    note: 'the image is a contact sheet with the middle frame of every shot, numbered in order with its time range',
    pngs: [await base64(await sheet(frames, shots.map((s, i) => frameLabel(i, s))))],
  }
}

async function cutOf(id: unknown) {
  const node = nodeById(String(id))
  if (!isEdit(node)) throw new Error(`${JSON.stringify(id)} is not a smart edit node`)
  const edit = useEdit.getState()
  return { node, tl: edit.nodeId === node.id ? edit.tl : await syncedTimeline(node) }
}

function saveCut(node: ReelNode, tl: Timeline) {
  if (useEdit.getState().nodeId === node.id) useEdit.getState().commit(tl)
  else useReel.getState().patch(node.id, { timeline: tl })
}

export async function addSubtitles(args: Args) {
  const { node, tl } = await cutOf(args.id)
  const items = textItems(args.subtitles, DEFAULT_STYLE)
  if (!items.length) throw new Error('subtitles must list at least one {start, end, text}')
  const subtitles = [...(args.replace ? [] : tl.subtitles), ...items].sort((a, b) => a.startTime - b.startTime)
  saveCut(node, compact({ ...tl, subtitles }))
  return { id: node.id, subtitles: subtitles.length }
}

export async function addTransition(args: Args) {
  const { node, tl } = await cutOf(args.id)
  const clips = mainClips(tl)
  const index = Math.round(Number(args.clip))
  if (!(index >= 1 && index < clips.length)) throw new Error(`clip must be a main track clip index from 1 to ${clips.length - 1} (the transition goes into that clip)`)
  const type = String(args.type ?? 'fade')
  if (type !== 'none' && !TRANSITIONS.includes(type as TransitionType)) throw new Error(`type must be none or one of ${TRANSITIONS.join(', ')}`)
  const duration = Math.min(2, Math.max(0.2, Number(args.duration) || 1))
  saveCut(node, setTransition(tl, [clips[index].id], type === 'none' ? undefined : { type: type as TransitionType, duration }))
  return { id: node.id, clip: index, transition: type === 'none' ? null : { type, duration } }
}

export async function extractFrames(args: Args) {
  const { node, src } = videoNode(args.id)
  const video = await openVideo(src)
  const end = Math.max(0, video.duration - 0.05)
  const times: number[] = Array.isArray(args.times) && args.times.length ? args.times.map((v: unknown) => Math.min(end, Math.max(0, Number(v) || 0))) : [0, end]
  const { addNode, link } = useReel.getState()
  const aspect = video.videoWidth / Math.max(1, video.videoHeight)
  const frames = []
  for (const time of times) {
    const url = await uploadCanvas(await frameAt(video, time, video.videoWidth), `frame-${round(time)}.png`)
    const id = addNode('image', node.position, { name: `${node.data.name} · ${round(time)}s`, outputs: [url], aspect })
    link(node.id, id)
    const at = placeNode(id, { near: node })
    frames.push({ id, time: round(time), x: at.x, y: at.y })
  }
  return { frames }
}
