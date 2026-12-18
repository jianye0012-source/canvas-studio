import { uploadFile } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import { BASE, sizeFor } from '../canvas/layout'
import { currentOutput, kindNode, nodeById, upstream, useReel, type NodeOf, type ReelNode } from '../canvas/store'
import { shotSize, type DirectorEngine, type ShotSource } from './engine'
import { isSceneEmpty, normalizeComposition, type Camera, type Composition, type Screenshot } from './model'
import { starterComposition } from './ops'
import { sceneRevision } from './revision'

const GAP = 120
const ROW = 80

/** A desk opened for the first time stands one person at the origin in front of the main camera, as a scene to start from. */
export const compositionOf = (node: NodeOf<'director3d'>): Composition => (node.data.composition
  ? normalizeComposition(node.data.composition, t('d3.cameraLabel', 1))
  : starterComposition(t('d3.cameraLabel', 1)))

export function connectedPanorama(nodeId: string): { url: string; nodeId: string } | null {
  const image = upstream(nodeId).find((n) => n.type === 'image' && currentOutput(n))
  return image ? { url: currentOutput(image)!, nodeId: image.id } : null
}

export function saveComposition(nodeId: string, composition: Composition) {
  useReel.getState().patch(nodeId, { composition })
}

export async function uploadShot(blob: Blob, name: string): Promise<string> {
  return uploadFile(blob, `${name.replace(/[\\/:*?"<>|\s]+/g, '_')}.jpg`)
}

function placeRight(director: ReelNode, w: number, h: number) {
  const { nodes, edges } = useReel.getState()
  const width = director.measured?.width ?? BASE
  const children = edges.filter((e) => e.source === director.id).map((e) => nodes.find((n) => n.id === e.target)).filter((n): n is ReelNode => !!n && n.position.x > director.position.x)
  const bottom = Math.max(...children.map((n) => n.position.y + (n.measured?.height ?? BASE)))
  return { x: director.position.x + width + GAP, y: children.length ? bottom + ROW : director.position.y, w, h }
}

export function sendShotToCanvas(nodeId: string, camera: Camera, shot: Screenshot, aspect: number): string | null {
  const director = nodeById(nodeId)
  if (!director) return null
  const [w, h] = sizeFor(aspect)
  const spot = placeRight(director, w, h)
  const { addNode, link, setGraph } = useReel.getState()
  const id = addNode('image', { x: spot.x, y: spot.y }, { outputs: [shot.imageUrl], aspect, name: `${director.data.name} ${camera.label}-${shot.label}` })
  link(nodeId, id)
  const { nodes, edges } = useReel.getState()
  setGraph(nodes.map((n) => (n.id === id ? { ...n, selected: false } : n)), edges)
  return id
}

export async function uploadPanorama(nodeId: string, file: File): Promise<void> {
  const director = nodeById(nodeId)
  if (!director) return
  const url = await uploadFile(file, file.name)
  const { addNode, link, setGraph } = useReel.getState()
  const [w] = sizeFor(2)
  const id = addNode('image', { x: director.position.x - w - GAP, y: director.position.y }, { outputs: [url], aspect: 2, name: file.name })
  const { nodes, edges } = useReel.getState()
  setGraph(nodes.map((n) => (n.id === id ? { ...n, selected: false } : n)), edges.filter((e) => e.target !== nodeId))
  link(id, nodeId)
  useReel.getState().patch(nodeId, { panorama: { url, source: 'local_upload', nodeId: id } })
}

export function unlinkPanorama(nodeId: string) {
  const source = connectedPanorama(nodeId)?.nodeId
  const { nodes, edges, setGraph, patch } = useReel.getState()
  if (source) setGraph(nodes, edges.filter((e) => e.target !== nodeId || e.source !== source))
  patch(nodeId, { panorama: undefined })
}

/** Whether the node wants a new cover for this scene; an empty scene drops the old one instead. */
export function coverDue(nodeId: string, composition: Composition): boolean {
  const node = kindNode(nodeId, 'director3d')
  if (!node) return false
  if (isSceneEmpty(composition)) {
    if (node.data.cover) useReel.getState().patch(nodeId, { cover: undefined, coverRevision: undefined })
    return false
  }
  return node.data.coverRevision !== sceneRevision(composition) || !node.data.cover
}

const covered = new WeakSet<DirectorEngine>()

/** At most once a session, as the original: when the editor closes from its own view, when an agent turn ends from the active camera. */
export function coverShot(engine: DirectorEngine, nodeId: string, composition: Composition, from: ShotSource): Promise<Blob> | null {
  if (covered.has(engine) || !coverDue(nodeId, composition)) return null
  covered.add(engine)
  const { width, height } = shotSize(composition.aspectRatio)
  return engine.whenLoaded().catch(() => undefined).then(() => engine.shots.image(from, width, height))
}

export async function saveCover(nodeId: string, composition: Composition, shot: Blob) {
  const revision = sceneRevision(composition)
  const cover = await uploadShot(shot, `${nodeById(nodeId)?.data.name ?? ''}-${revision}`)
  if (nodeById(nodeId)) useReel.getState().patch(nodeId, { cover, coverRevision: revision })
}
