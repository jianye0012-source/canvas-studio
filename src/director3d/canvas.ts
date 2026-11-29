import { uploadFile } from '../platform/gateway/api'
import { t } from '../platform/i18n'
import { BASE, sizeFor } from '../canvas/layout'
import { currentOutput, kindNode, nodeById, upstream, useReel, type NodeOf, type ReelNode } from '../canvas/store'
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
  const { nodes, edges, setGraph, patch } = useReel.getState()
  setGraph(nodes, edges.filter((e) => e.target !== nodeId))
  patch(nodeId, { panorama: undefined })
}

export async function updateCover(nodeId: string, composition: Composition, capture: () => Promise<Blob>) {
  const node = kindNode(nodeId, 'director3d')
  if (!node) return
  if (isSceneEmpty(composition)) {
    if (node.data.cover) useReel.getState().patch(nodeId, { cover: undefined, coverRevision: undefined })
    return
  }
  const revision = sceneRevision(composition)
  if (node.data.coverRevision === revision && node.data.cover) return
  const cover = await uploadShot(await capture(), `${node.data.name}-${revision}`)
  if (nodeById(nodeId)) useReel.getState().patch(nodeId, { cover, coverRevision: revision })
}
