import type { XYPosition } from '@xyflow/react'

import { STYLE_SIZE } from '../canvas/layout'
import { freeSpot } from '../canvas/placement'
import { markUsed, materialOf, type Material } from './materials'
import { upstream, useReel, type NodeOf, type ReelNode } from '../canvas/store'
import { mergeDirection, type Direction, type Merged } from '../direction/direction'
import { lookName } from '../direction/labels'

const STYLE_GAP = 100

export const STYLE_TARGETS = ['image', 'video', 'script']

export const lookNodesOf = (id: string) => upstream(id).filter((n): n is NodeOf<'style'> => n.type === 'style')

export function nodeDirection(node: ReelNode): Merged {
  const own = node.type === 'image' || node.type === 'video' ? node.data.settings.direction : undefined
  return mergeDirection(own, lookNodesOf(node.id).map((n) => ({ id: n.id, direction: n.data.settings })))
}

export const nodeStyle = (node: ReelNode) => materialOf(nodeDirection(node).direction.style)

export function placeLook(direction: Direction, at: XYPosition, target?: ReelNode): string {
  const { addNode, link, patch } = useReel.getState()
  const pos = target
    ? freeSpot({ x: target.position.x - STYLE_SIZE - STYLE_GAP, y: target.position.y }, STYLE_SIZE, STYLE_SIZE)
    : { x: at.x - STYLE_SIZE / 2, y: at.y - STYLE_SIZE / 2 }
  const id = addNode('style', pos, { name: lookName(direction), settings: direction })
  const m = materialOf(direction.style)
  if (target) {
    link(id, target.id)
    if (m?.base && target.type === 'image') patch(target.id, { model: m.base })
  }
  if (m) markUsed(m.id)
  return id
}

export const placeStyle = (m: Material, at: XYPosition, target?: ReelNode) => placeLook({ style: m.id }, at, target)

export function setLook(id: string, direction: Direction) {
  const { patch, nodes, edges } = useReel.getState()
  patch(id, { name: lookName(direction), settings: direction })
  const m = materialOf(direction.style)
  if (m?.base) for (const e of edges.filter((x) => x.source === id)) if (nodes.find((n) => n.id === e.target)?.type === 'image') patch(e.target, { model: m.base })
  if (m) markUsed(m.id)
}

