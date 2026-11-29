import { absolute, size } from '../canvas/commands'
import { GAP, placeNode } from '../canvas/placement'
import { currentOutput, isEdit, isKind, nodeById, useReel, type ReelNode } from '../canvas/store'
import { shotKey, shotNode } from '../script/script'
import { editNode } from '../storyboard/storyboard'
import { editTimeline } from '../timeline/agent'
import { TRANSITIONS } from '../timeline/model'
import { probe } from '../timeline/sources'

type Args = Record<string, any>

export interface CutPlan { videos: ReelNode[]; voices: { node: ReelNode; shot: number }[]; missing: string[] }

const playable = (n: ReelNode | undefined): n is ReelNode => !!n && n.type === 'video' && !isEdit(n) && !!currentOutput(n)

export function planCut(args: Args, nodes: ReelNode[]): CutPlan {
  if (args.script) {
    const script = nodes.find((n) => n.id === String(args.script))
    if (!script || !isKind(script, 'script') || !script.data.script) throw new Error(`${JSON.stringify(args.script)} is not a script node with shots`)
    const videos: ReelNode[] = []
    const voices: CutPlan['voices'] = []
    const missing: string[] = []
    for (const shot of script.data.script.shots) {
      const video = shotNode(nodes, script.id, shot, 'video')
      if (!playable(video)) { missing.push(String(shot.number)); continue }
      const at = videos.push(video) - 1
      const prefix = `${script.id}:voice${shotKey(shot)}#`
      for (const n of nodes) if (n.type === 'audio' && n.data.scriptRef?.startsWith(prefix) && currentOutput(n)) voices.push({ node: n, shot: at })
    }
    return { videos, voices: args.voiceovers === false ? [] : voices, missing }
  }
  const ids: string[] = Array.isArray(args.ids) ? args.ids.map(String) : []
  const videos = ids.map((id) => nodes.find((n) => n.id === id)).filter(playable)
  return { videos, voices: [], missing: ids.filter((id) => !videos.some((v) => v.id === id)) }
}

export async function assembleCut(args: Args) {
  const nodes = useReel.getState().nodes
  const plan = planCut(args, nodes)
  if (!plan.videos.length) throw new Error('no finished shot videos to cut; generate them first (script_action generate_videos)')
  const music = args.music ? nodeById(String(args.music)) : undefined
  if (args.music && !(music && (music.type === 'audio' || music.type === 'video') && currentOutput(music))) throw new Error(`music ${JSON.stringify(args.music)} is not an audio node with a result`)
  const type = String(args.transition?.type ?? args.transition ?? '')
  const transition = TRANSITIONS.includes(type as never) ? { type, duration: Math.min(2, Math.max(0.2, Number(args.transition?.duration) || 0.5)) } : undefined
  const starts: number[] = []
  let at = 0
  for (const v of plan.videos) {
    starts.push(at)
    at += (await probe(currentOutput(v)!)).duration
  }
  const before = new Set(nodes.map((n) => n.id))
  const id = await editNode(plan.videos)
  if (!before.has(id)) {
    const right = plan.videos.reduce((a, b) => (absolute(b).x + size(b)[0] > absolute(a).x + size(a)[0] ? b : a))
    placeNode(id, { at: { x: absolute(right).x + size(right)[0] + GAP, y: absolute(right).y } })
  }
  if (args.name) useReel.getState().patch(id, { name: String(args.name) })
  const audio = [
    ...plan.voices.map((v) => ({ source: v.node.id, start: starts[v.shot], video_clip: v.shot })),
    ...(music ? [{ source: music.id, start: 0, out: at, volume_db: -12, track: 1 }] : []),
  ]
  const out = await editTimeline({
    id,
    clips: plan.videos.map((v, i) => ({ source: v.id, ...(transition && i ? { transition } : {}) })),
    ...(audio.length ? { audio } : {}),
  })
  const note = 'export the cut with run_nodes on id when the user wants the file'
  return { ...out, shots: plan.videos.map((v) => v.id), voiceovers: plan.voices.length, music: !!music, missing: plan.missing, note }
}
