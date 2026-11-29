import { rateHistory } from '../library/library'
import { currentOutput, nodeById, useReel, type ReelNode } from './store'

export const ratingOf = (node: ReelNode, src = currentOutput(node)) => (src ? node.data.ratings?.[src] ?? node.data.rating ?? 0 : 0)

export function setRating(id: string, src: string, value: number) {
  const node = nodeById(id)
  if (node) useReel.getState().patch(id, { ratings: { ...node.data.ratings, [src]: value } })
}

export function rate(node: ReelNode, value: number) {
  const src = currentOutput(node)
  if (!src) return
  const next = ratingOf(node) === value ? 0 : value
  setRating(node.id, src, next)
  rateHistory([src], next)
}

export function rateNodes(nodes: ReelNode[], value: number) {
  if (nodes.length === 1) return rate(nodes[0], value)
  const srcs = nodes.flatMap((n) => {
    const src = currentOutput(n)
    if (src) setRating(n.id, src, value)
    return src ? [src] : []
  })
  rateHistory(srcs, value)
}
