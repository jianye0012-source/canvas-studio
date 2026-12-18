import { ViewportPortal, useReactFlow, type NodeChange, type NodePositionChange } from '@xyflow/react'
import { useCallback, useRef } from 'react'
import { create } from 'zustand'

import { alignDrag, type GuideLine, type Hold } from '../alignGuides'
import type { Box } from '../cull'
import type { ReelNode } from '../store'
import { useUi } from './uiState'

const REACH = 8
const NONE: GuideLine[] = []

const useLines = create<{ lines: GuideLine[] }>(() => ({ lines: NONE }))

interface Session { targets: Box[]; held: Hold }

type Move = NodePositionChange & { position: { x: number; y: number } }

export function useAlignedDrag(apply: (changes: NodeChange<ReelNode>[]) => void) {
  const rf = useReactFlow<ReelNode>()
  const session = useRef<Session | null>(null)

  return useCallback((changes: NodeChange<ReelNode>[]) => {
    const moves = changes.filter((c): c is Move => c.type === 'position' && !!c.position)
    if (!moves.length || !useUi.getState().snap) return apply(changes)
    if (moves.some((c) => !c.dragging)) {
      session.current = null
      useLines.setState({ lines: NONE })
      return apply(changes.map((c) => (c.type === 'position' ? { ...c, position: undefined } : c)))
    }

    const ids = new Set(moves.map((c) => c.id))
    const boxes = moves.flatMap((c) => {
      const n = rf.getInternalNode(c.id)
      const { width, height } = n?.measured ?? {}
      if (!n || !width || !height) return []
      return [{ x: c.position.x + n.internals.positionAbsolute.x - n.position.x, y: c.position.y + n.internals.positionAbsolute.y - n.position.y, w: width, h: height }]
    })
    if (!boxes.length) return apply(changes)
    const x = Math.min(...boxes.map((b) => b.x))
    const y = Math.min(...boxes.map((b) => b.y))
    const moving = { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y }

    session.current ??= { targets: targetsOf(rf.getNodes(), ids, (id) => rf.getInternalNode(id)?.internals.positionAbsolute), held: {} }
    const { dx, dy, lines, held } = alignDrag(moving, session.current.targets, REACH / rf.getZoom(), session.current.held)
    session.current.held = held
    useLines.setState({ lines: lines.length ? lines : NONE })
    apply(changes.map((c) => (c.type === 'position' && c.position && ids.has(c.id) ? { ...c, position: { x: c.position.x + dx, y: c.position.y + dy } } : c)))
  }, [apply, rf])
}

function targetsOf(nodes: ReelNode[], moving: Set<string>, at: (id: string) => { x: number; y: number } | undefined): Box[] {
  const parent = new Map(nodes.map((n) => [n.id, n.parentId]))
  const chain = (id: string) => {
    const out: string[] = []
    for (let p = parent.get(id); p; p = parent.get(p)) out.push(p)
    return out
  }
  const above = new Set([...moving].flatMap(chain))
  return nodes.flatMap((n) => {
    const p = at(n.id)
    const { width, height } = n.measured ?? {}
    if (!p || !width || !height || n.hidden || moving.has(n.id) || above.has(n.id) || chain(n.id).some((id) => moving.has(id))) return []
    return [{ x: p.x, y: p.y, w: width, h: height }]
  })
}

export function AlignGuides() {
  const lines = useLines((s) => s.lines)
  if (!lines.length) return null
  return (
    <ViewportPortal>
      <svg className="cr-align-guides">
        {lines.map((l) => <path key={l.axis} d={l.axis === 'x' ? `M ${l.at},${l.from} V ${l.to}` : `M ${l.from},${l.at} H ${l.to}`} />)}
      </svg>
    </ViewportPortal>
  )
}
