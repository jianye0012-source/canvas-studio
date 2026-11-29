import { nodeById, upstream, useReel, type ReelNode } from '../../canvas/store'
import { lookNodesOf, nodeDirection, placeLook, setLook } from '../../generation/styleNode'
import { isEmpty, onlyCategory, withoutCategory, type Category, type Direction, type Merged } from '../direction'

export interface Owner { id: string; kind: 'image' | 'video' | 'style'; own: Direction; merged: Merged }

export function ownerOf(node: ReelNode): Owner | null {
  if (node.type === 'style') return { id: node.id, kind: 'style', own: node.data.settings, merged: { direction: node.data.settings, from: {} } }
  if (node.type !== 'image' && node.type !== 'video') return null
  return { id: node.id, kind: node.type, own: node.data.settings.direction ?? {}, merged: nodeDirection(node) }
}

export const wiredKey = (id: string) => JSON.stringify(upstream(id).filter((n) => n.type === 'style').map((n) => [n.id, n.data.name, n.data.settings]))

function fresh(id: string): Owner | null {
  const node = nodeById(id)
  return node ? ownerOf(node) : null
}

function writeOwn(id: string, next: Direction) {
  const owner = fresh(id)
  const node = nodeById(id)
  if (!owner || !node) return
  if (owner.kind === 'style') return setLook(id, next)
  useReel.getState().patch(id, { settings: { ...node.data.settings, direction: isEmpty(next) ? undefined : next } })
}

export function patchOwn(id: string, part: Direction) {
  const owner = fresh(id)
  if (owner) writeOwn(id, { ...owner.own, ...part })
}

export function clearOwn(id: string, c: Category) {
  const owner = fresh(id)
  if (owner) writeOwn(id, withoutCategory(owner.own, c))
}

export function pinToCanvas(id: string, c: Category): string | null {
  const owner = fresh(id)
  const node = nodeById(id)
  if (!owner || !node || owner.kind === 'style') return null
  const look = onlyCategory(owner.own, c)
  if (isEmpty(look)) return null
  writeOwn(id, withoutCategory(owner.own, c))
  return placeLook(look, node.position, node)
}

export const sourceName = (id: string | undefined) => (id ? nodeById(id)?.data.name ?? '' : '')

export const overridden = (owner: Owner, c: Category) => lookNodesOf(owner.id).some((n) => onlyCategoryHas(n.data.settings, c))

const onlyCategoryHas = (d: Direction, c: Category) => !isEmpty(onlyCategory(d, c))
