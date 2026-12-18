import { focusOn } from '../canvas/focus'
import { upstream } from '../canvas/store'
import { t } from '../platform/i18n'
import { addPropHere, commit, patchEntity, spotAt, viewToCamera } from './edit'
import { clearOfLights } from './ops'
import { shotSize } from './engine'
import { focalToFov } from './lens'
import { isLight, LIGHT_ASSETS, LIGHT_DEFAULTS } from './lighting'
import type { Camera, Lighting, Prop } from './model'
import { scene, useDirector } from './store'
import { motionReference, shotToImage, shotToVideo, type MotionReference } from './toGeneration'

export type LightKind = (typeof LIGHT_ASSETS)[number]

function editor() {
  const { engine, nodeId, composition } = useDirector.getState()
  if (!engine || !nodeId || !composition) throw new Error(t('d3g.editorClosed'))
  return { engine, nodeId, composition }
}

export function addLight(kind: LightKind, patch: Partial<Prop> = {}): string {
  editor()
  const off = LIGHT_DEFAULTS[kind].position!
  // lights are kept apart by where they hang, so a new one is not put inside the last one
  const hung = { ...scene(), props: scene().props.map((p) => (isLight(p.assetId) ? { ...p, position: { ...p.position, x: p.position.x - off.x, z: p.position.z - off.z } } : p)) }
  const at = clearOfLights(hung, spotAt())
  addPropHere(kind, { ...LIGHT_DEFAULTS[kind], position: { x: at.x + off.x, y: off.y, z: at.z + off.z }, ...patch })
  return useDirector.getState().selected[0]
}

export function setLighting(lighting: Lighting, transient = false) {
  editor()
  commit({ ...scene(), environment: { ...scene().environment, lighting } }, transient)
}

export function setLens(cameraId: string, mm: number) {
  editor()
  patchEntity<Camera>({ kind: 'camera', id: cameraId }, { fov: focalToFov(mm) })
}

export function frameCamera(cameraId: string) {
  editor()
  viewToCamera(cameraId)
}

/** The nodes a render made, from the last one back to the director (not included): what the toast's button shows on the canvas. */
function madeFrom(id: string, director: string): string[] {
  const ids: string[] = []
  const walk = (at: string) => {
    if (at === director || ids.includes(at)) return
    ids.push(at)
    for (const up of upstream(at)) walk(up.id)
  }
  walk(id)
  return ids
}

/** Closes the editor and shows these nodes on the canvas. */
function revealOnCanvas(ids: string[]) {
  useDirector.getState().close()
  setTimeout(() => focusOn(ids), 60)
}

const created = (ids: string[], text: string) => useDirector.getState().notify(text, { label: t('d3g.view'), run: () => revealOnCanvas(ids) })

/** The last screenshot sent to the canvas: a second press on it right after is the same request, not a new one. */
let lastSent = { key: '', at: 0 }
const AGAIN_MS = 2500

export async function shotToGeneration(cameraId: string, shotId: string, kind: 'image' | 'video'): Promise<string | null> {
  const { nodeId, composition } = editor()
  const camera = composition.cameras.find((c) => c.id === cameraId)
  const shot = camera?.screenshots.find((s) => s.id === shotId)
  const key = `${shotId}:${kind}`
  if (!camera || !shot || useDirector.getState().rendering !== null || (lastSent.key === key && Date.now() - lastSent.at < AGAIN_MS)) return null
  lastSent = { key, at: Date.now() }
  const { width, height } = shotSize(composition.aspectRatio)
  useDirector.setState({ rendering: 0 })
  try {
    const id = await (kind === 'video' ? shotToVideo : shotToImage)(nodeId, camera, shot, width / height)
    if (id) created(madeFrom(id, nodeId), t('d3g.created'))
    return id
  } finally {
    useDirector.setState({ rendering: null })
  }
}

/** Renders the motion reference with its progress shown in the editor; a second press while one runs does nothing. */
export async function exportMotionReference(fps = 30): Promise<MotionReference | null> {
  const { engine, nodeId, composition } = editor()
  if (useDirector.getState().rendering !== null) return null
  useDirector.setState({ rendering: 0 })
  try {
    const made = await motionReference(engine, nodeId, composition, fps, (k) => useDirector.setState({ rendering: Math.min(0.99, k) }))
    useDirector.setState({ rendering: null })
    created([made.video, made.render, made.shot, made.depth], t('d3g.motionDone'))
    return made
  } finally {
    useDirector.setState({ rendering: null })
  }
}
