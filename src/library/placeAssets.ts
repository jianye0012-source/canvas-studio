import type { XYPosition } from '@xyflow/react'

import { groupNodes } from '../canvas/commands'
import { focusOn } from '../canvas/focus'
import { freeSpot, ROW, sizeOfNew } from '../canvas/placement'
import { useReel } from '../canvas/store'
import { defaultSettings } from '../generation/settings'
import type { AssetItem, MediaAsset } from './assets'

const GAP = 40

interface Where { at?: XYPosition; centre: XYPosition; group?: string }

const dataOf = (i: AssetItem) => ({ settings: defaultSettings(i.type), ...structuredClone(i.data) })

function layout(sizes: [number, number][], grid: boolean) {
  const cols = grid ? Math.ceil(Math.sqrt(sizes.length)) : 1
  const rows = Math.ceil(sizes.length / cols)
  const widths = Array.from({ length: cols }, (_, c) => Math.max(...sizes.filter((_, i) => i % cols === c).map((s) => s[0])))
  const heights = Array.from({ length: rows }, (_, r) => Math.max(...sizes.filter((_, i) => Math.floor(i / cols) === r).map((s) => s[1])))
  const left = widths.map((_, c) => widths.slice(0, c).reduce((sum, w) => sum + w + GAP, 0))
  const top = heights.map((_, r) => heights.slice(0, r).reduce((sum, h) => sum + h + ROW, 0))
  const spots = sizes.map((_, i) => ({ x: left[i % cols], y: top[Math.floor(i / cols)] }))
  return { spots, width: left[cols - 1] + widths[cols - 1], height: top[rows - 1] + heights[rows - 1] }
}

export function placeAssets(assets: MediaAsset[], { at, centre, group }: Where): string[] {
  const items = assets.flatMap((a) => a.items)
  if (!items.length) return []
  const data = items.map(dataOf)
  const { spots, width, height } = layout(items.map((i, k) => sizeOfNew({ type: i.type, data: data[k] } as never)), !!group)
  const origin = at ?? freeSpot({ x: centre.x - width / 2, y: centre.y - height / 2 }, width, height)
  const { addNode } = useReel.getState()
  const ids = items.map((i, k) => addNode(i.type, { x: Math.round(origin.x + spots[k].x), y: Math.round(origin.y + spots[k].y) }, data[k]))
  const box = group ? groupNodes(ids, group, undefined, 1) : null
  const picked = box ? [box] : ids
  if (!at) focusOn(picked)
  else {
    const { nodes, edges, setGraph } = useReel.getState()
    setGraph(nodes.map((n) => ({ ...n, selected: picked.includes(n.id) })), edges)
  }
  return picked
}
