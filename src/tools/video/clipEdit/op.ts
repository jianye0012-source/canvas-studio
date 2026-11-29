import { t } from '../../../platform/i18n'
import { mediaInfo } from '../../../platform/mediaInfo'
import { chained } from '../../../generation/ops'
import { snap } from '../../../platform/snap'
import { VIDEO_AREAS, videoResolution, videoSize } from '../../../generation/size'
import { VIDEO_RESOLUTIONS } from '../../../generation/defaults'
import { areaLook } from '../subjectPreview'
import type { Box } from '../videoOps'
import type { OpDef } from '../../ops'
import { areaOf, bitsCanvas, grabFrameAt, scopeOf, type Area } from './derive'
import { pointOf } from '../firstFrame/op'
import { KIND, stepsOf, windowsOf, type ClipMode, type ClipPlan, type Engine, type PartMark } from './plan'
import { applyPrompt, wholeFields, wholePromptOf } from './prompts'
import { uploadCanvas } from '../../../platform/media'

declare module '../../ops' {
  interface ToolOps {
    clipEdit: {
      type: 'clipEdit'
      /** Clicked parts, a marked area (box or brush) or no mark at all (the whole clip). */
      mode: ClipMode
      engine?: Engine
      text: string
      /** The reference frame's index and its picture as step one edited it. */
      at: number
      frame?: string
      /** What a marked area shows after the edit, in English. */
      look?: string
      parts?: PartMark[]
      /** The box or brush the user marked (a mask picture), or a box from the agent. */
      hint?: string
      box?: Box
      /** The changed area, the people in front of it and the camera, when the panel found them already. */
      area?: Area
    }
  }
}

/** The research default: Wan VACE kept the edited frame best, with the cleanest edges, in a third of H3's time. */
export const DEFAULT_ENGINE: Engine = 'vace'

/** Wan VACE works at up to this area: at 1344 × 768 it took 375 s for 2.5 s on a Spark against about 180 s here. */
const VACE_AREA = 1008 * 576

function vaceSize([w, h]: [number, number]): [number, number] {
  const k = Math.min(1, Math.sqrt(VACE_AREA / (w * h)))
  return [snap(w * k, 16), snap(h * k, 16)]
}

/** H3 runs at the source's own resolution, or the default one when the source is bigger: a 480p clip is not redrawn at 720p. */
function h3Size([w, h]: [number, number]): [number, number] {
  const fits = VIDEO_RESOLUTIONS.find((r) => w * h <= VIDEO_AREAS[r] * 1.1) ?? VIDEO_RESOLUTIONS[VIDEO_RESOLUTIONS.length - 1]
  const cap = videoResolution()
  return videoSize(w / h, VIDEO_RESOLUTIONS.indexOf(fits) < VIDEO_RESOLUTIONS.indexOf(cap) ? fits : cap)
}

async function boxHint([x, y, bw, bh]: Box, [w, h]: [number, number]): Promise<string> {
  const c = bitsCanvas(new Uint8Array(w * h), w, h)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(x * w, y * h, bw * w, bh * h)
  return uploadCanvas(c, 'edit-hint.png')
}

export type ClipEditOp = Extract<import('../../ops').Op, { type: 'clipEdit' }>

/**
 * Step two of a video edit: the edited reference frame carried through the clip. A mask step finds the area in every frame (tracked parts,
 * or the changed area without the people in front of it); the apply step runs Wan VACE, MiniMax H3 or the user's workflow in windows
 * the model can take, and the result goes back onto the source through the faded mask with the source's sound and length.
 */
export async function clipPlan(op: ClipEditOp, video: string, edited: string): Promise<ClipPlan> {
  const info = await mediaInfo(video)
  const size: [number, number] = [info.width, info.height]
  const at = Math.min(Math.max(0, op.at), info.frames - 1)
  const frame = op.frame ?? await grabFrameAt(video, at, info.fps)
  const hint = op.hint ?? (op.box ? await boxHint(op.box, size) : undefined)
  // a part named with a point but no box yet (the agent's call): the object at the point bounds the search, as a click does in the panel
  const parts = op.parts && await Promise.all(op.parts.map(async (m) => (m.noun && !m.scope && m.points[0] ? { ...m, scope: await scopeOf(frame, m.points[0], size) } : m)))
  const area = op.mode === 'part' ? undefined : op.area ?? await areaOf(video, frame, edited, at, info.fps, info.frames, size, op.mode === 'area' ? hint : undefined)
  if (op.mode === 'area' && !area?.region) throw new Error(t('ce.noChange'))
  // a changed area that stays put only fits a still camera: tracking it through a moving shot drifted off it on a Spark (flower shop)
  if (op.mode === 'area' && area?.moving) throw new Error(t('ce.needStill'))
  const masked = op.mode === 'part' || (!!area?.region && !area.moving)
  const engine = op.mode === 'whole' ? 'h3' : op.engine ?? DEFAULT_ENGINE
  const look = op.mode !== 'part' && engine !== 'h3' && !op.look ? await areaLook(op.text).catch(() => undefined) : op.look
  const prompt = op.mode === 'whole' && engine === 'h3' ? wholePromptOf(await wholeFields(op.text, frame, edited)) : applyPrompt(op.mode, engine, op.text, look, parts)
  return {
    video, edited, at, mode: op.mode, engine, size,
    work: engine === 'vace' ? vaceSize(size) : engine === 'h3' ? h3Size(size) : size,
    fps: info.fps, frames: info.frames, audio: info.audio, prompt,
    ...(parts?.length ? { parts } : {}),
    ...(masked && area?.region ? { region: area.region, footprint: area.footprint, front: area.front } : {}),
    masked, windows: windowsOf(info.frames, at, engine), seed: Math.floor(Math.random() * 2 ** 31),
  }
}

export default {
  type: 'clipEdit',
  output: 'video',
  needs: 'video',
  missing: (_op, inputs) => (!inputs.videos.length ? 'media' : !inputs.images.length ? 'image' : null),
  async build(op, inputs) {
    const plan = await clipPlan(op, inputs.videos[0], inputs.images[0])
    return chained({ kind: KIND, steps: stepsOf(plan), data: plan })
  },
  agent: {
    name: 'edit_video',
    params: (p) => {
      const box = Array.isArray(p.box) && p.box.length === 4 ? (p.box.map(Number) as Box) : undefined
      const mode: ClipMode = p.target ? 'part' : box ? 'area' : 'whole'
      return {
        type: 'clipEdit', mode, text: String(p.instruction ?? ''), at: Math.max(0, Math.round(Number(p.frame) || 0)),
        ...(p.engine === 'quality' ? { engine: 'h3' as const } : p.engine === 'fast' ? { engine: 'vace' as const } : {}),
        ...(p.target ? { parts: [{ points: pointOf(p.point) ? [pointOf(p.point)!] : [], noun: String(p.target), text: String(p.instruction ?? '') }] } : {}),
        ...(box ? { box } : {}),
      }
    },
    links: (p) => (typeof p.first_frame === 'string' ? [p.first_frame] : []),
  },
} satisfies OpDef<'clipEdit'>
