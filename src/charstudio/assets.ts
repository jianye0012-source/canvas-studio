import { editBase } from '../generation/base'
import { tasksOf } from '../generation/ops'
import { imageDims } from '../platform/media'
import { create } from 'zustand'

import { queuePrompt, waitForFiles } from '../platform/gateway/queue'
import { findFaces } from '../tools/image/facePick'
import { t } from '../platform/i18n'
import { loadSubjects, patchState, stateOf, subjectLink, useLibrary, type Slot } from '../library/library'
import { loadImage, uploadCanvas } from '../platform/media'
import { defaultSettings } from '../generation/settings'
import { scenePrompt } from '../generation/scenes'
import { imageSize } from '../generation/size'
import { isMedia, useReel, type ReelNode } from '../canvas/store'
import { editImage } from './edit'

export type AssetKind = 'avatar' | 'expression' | 'turnaround'

export const ASSET_KINDS: AssetKind[] = ['avatar', 'expression', 'turnaround']

const AVATAR_RATIO = 3 / 4

export const assetKey = (subject: string, state: string | null) => `${subject}:${state ?? ''}`

export const useAssetJobs = create<{ running: Record<string, AssetKind[]>; failed: Record<string, AssetKind[]> }>(() => ({ running: {}, failed: {} }))

const toggle = (field: 'running' | 'failed', key: string, kind: AssetKind, on: boolean) => useAssetJobs.setState((s) => {
  const list = (s[field][key] ?? []).filter((k) => k !== kind)
  return { [field]: { ...s[field], [key]: on ? [...list, kind] : list } }
})

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

async function avatarCrop(image: string): Promise<string> {
  const img = await loadImage(image)
  const [w, h] = [img.naturalWidth, img.naturalHeight]
  const faces = await findFaces(image, w, h)
  const face = faces.sort((a, b) => (b[2] - b[0]) * (b[3] - b[1]) - (a[2] - a[0]) * (a[3] - a[1]))[0]
  if (!face) throw new Error(t('p3s.noFace'))
  const [fw, fh] = [face[2] - face[0], face[3] - face[1]]
  const [cx, cy] = [face[0] + fw / 2, face[1] + fh / 2]
  const fit = Math.min(h, w / AVATAR_RATIO)
  const room = Math.min(fit, 2 * cy, 2 * (h - cy), (2 * cx) / AVATAR_RATIO, (2 * (w - cx)) / AVATAR_RATIO)
  const ch = Math.min(fit, Math.max(fh, fw / AVATAR_RATIO, Math.min(3 * Math.max(fw, fh), room)))
  const cw = ch * AVATAR_RATIO
  const canvas = document.createElement('canvas')
  ;[canvas.width, canvas.height] = [Math.round(cw), Math.round(ch)]
  canvas.getContext('2d')!.drawImage(img, clamp(cx - cw / 2, 0, w - cw), clamp(cy - ch / 2, 0, h - ch), cw, ch, 0, 0, canvas.width, canvas.height)
  return uploadCanvas(canvas, 'character-half-body.png')
}

async function upscale(image: string, onQueued: (id: string, result: string) => void): Promise<string> {
  const [w, h] = await imageDims(image)
  const built = await editBase({ image, prompt: 'Render this exact picture at a higher resolution: same content, colours and face; restore fine detail.', size: [w * 2, h * 2], tool: 'charUpscale' })
  const id = await queuePrompt(tasksOf(built)[0])
  onQueued(id, '9')
  const [out] = await waitForFiles(id, '9')
  return out
}

const sheetSize = (ratio: string) => imageSize({ ...defaultSettings('image'), ratio, resolution: '1K' })

function generateAsset(kind: AssetKind, image: string, onQueued: (id: string, result: string) => void): Promise<string> {
  if (kind === 'avatar') return avatarCrop(image).then((crop) => upscale(crop, onQueued))
  if (kind === 'expression') return editImage(image, scenePrompt('expression_sheet', true, ''), undefined, onQueued, sheetSize('3:4'))
  return editImage(image, scenePrompt('character_setting_sheet', true, ''), undefined, onQueued, sheetSize('16:9'))
}

const waiting = (subject: string, state: string | null, slot: Slot) => useReel.getState().nodes.filter((n) => {
  const link = isMedia(n) ? n.data.subject : undefined
  return link?.id === subject && (link.state ?? null) === state && link.slot === slot && !n.data.outputs.length
})

async function runAsset(subject: string, state: string | null, kind: AssetKind) {
  const key = assetKey(subject, state)
  const s = useLibrary.getState().subjects.find((x) => x.id === subject)
  if (!s || useAssetJobs.getState().running[key]?.includes(kind)) return
  const source = stateOf(s, state).image
  const { patch } = useReel.getState()
  toggle('failed', key, kind, false)
  toggle('running', key, kind, true)
  try {
    const url = await generateAsset(kind, source, (id, result) => waiting(subject, state, kind).forEach((n) => patch(n.id, { job: { id, started: Date.now(), result, queue: [] }, error: '' })))
    const now = useLibrary.getState().subjects.find((x) => x.id === subject)
    if (!now || stateOf(now, state).image !== source) return
    await patchState(subject, state, (x) => ({ sheets: { ...x.sheets, [kind]: url } }))
    const saved = useLibrary.getState().subjects.find((x) => x.id === subject)!
    waiting(subject, state, kind).forEach((n) => patch(n.id, { outputs: [url], current: 0, job: null, subject: subjectLink(saved, state, kind) }))
  } catch (e) {
    toggle('failed', key, kind, true)
    waiting(subject, state, kind).forEach((n) => patch(n.id, { job: null, error: e instanceof Error ? e.message : String(e) }))
  } finally {
    toggle('running', key, kind, false)
  }
}

export const queueAssets = (subject: string, state: string | null, kinds: AssetKind[]) => Promise.all(kinds.map((k) => runAsset(subject, state, k)))

/** The character sheet a canvas node is still waiting for, which generating it makes again instead of a picture from its prompt. */
export function pendingAsset(node: ReelNode): { subject: string; state: string | null; kind: AssetKind } | null {
  const link = isMedia(node) && !node.data.outputs.length ? node.data.subject : undefined
  const kind = ASSET_KINDS.find((k) => k === link?.slot)
  return link && kind ? { subject: link.id, state: link.state ?? null, kind } : null
}

export async function rerunAsset({ subject, state, kind }: { subject: string; state: string | null; kind: AssetKind }) {
  if (!useLibrary.getState().subjects.some((s) => s.id === subject)) await loadSubjects()
  await runAsset(subject, state, kind)
}
