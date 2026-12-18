import { BaseEdge, getBezierPath, Position, useStore, ViewportPortal, type EdgeProps, type ReactFlowState, type XYPosition } from '@xyflow/react'
import { shallow } from 'zustand/shallow'

import { useUi } from './uiState'
import '../../styles/canvas.css'

const SPAN = 36
const STEPS = 6
const PEAK = 0.9

const COMET = Array.from({ length: STEPS }, (_, i) => {
  const before = (PEAK * i) / STEPS
  const after = (PEAK * (i + 1)) / STEPS
  const lead = (SPAN * i) / STEPS
  return { dash: `0 ${lead} ${SPAN - lead} ${100 - SPAN}`, opacity: (after - before) / (1 - before) }
})

/** Edges from one node into several cells of a group (a grid split) are drawn as one edge to the group's left side, so they do not cross the cells. */
function bundled(s: ReactFlowState, id: string, source: string, target: string): { hidden: boolean; x?: number; y?: number } {
  const parent = s.nodeLookup.get(target)?.parentId
  if (!parent || s.nodeLookup.get(source)?.parentId === parent) return { hidden: false }
  const mates = s.edges.filter((e) => e.source === source && s.nodeLookup.get(e.target)?.parentId === parent)
  const group = s.nodeLookup.get(parent)
  if (mates.length < 2 || !group) return { hidden: false }
  if (mates[0].id !== id) return { hidden: true }
  return { hidden: false, x: group.internals.positionAbsolute.x, y: group.internals.positionAbsolute.y + (group.measured.height ?? 0) / 2 }
}

export function FlowEdge({ id, source, target, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, interactionWidth }: EdgeProps) {
  const bundle = useStore((s) => bundled(s, id, source, target), shallow)
  const to = bundle.x === undefined ? { targetX, targetY, targetPosition } : { targetX: bundle.x, targetY: bundle.y!, targetPosition: Position.Left }
  const [path] = getBezierPath({ sourceX, sourceY, sourcePosition, ...to })
  const lit = useStore((s) => !!(s.nodeLookup.get(source)?.selected || s.nodeLookup.get(target)?.selected))
  const flow = useUi((s) => s.edgeFlow)
  if (bundle.hidden) return null
  return (
    <>
      <BaseEdge id={id} path={path} className={lit ? 'is-lit' : undefined} interactionWidth={interactionWidth} />
      {lit && flow && (
        <g className="cr-edge-flow">
          <path d={path} pathLength={300} strokeDasharray={`${SPAN} ${100 - SPAN}`} strokeWidth={10} strokeOpacity={0.07} strokeLinecap="round" />
          <path d={path} pathLength={300} strokeDasharray={`${SPAN} ${100 - SPAN}`} strokeWidth={6} strokeOpacity={0.12} strokeLinecap="round" />
          {COMET.map((c) => <path key={c.dash} d={path} pathLength={300} strokeDasharray={c.dash} strokeWidth={4} strokeOpacity={c.opacity} />)}
        </g>
      )}
    </>
  )
}

export function PendingLink({ id, source, to }: { id: string; source: boolean; to: XYPosition }) {
  const node = useStore((s) => s.nodeLookup.get(id))
  if (!node) return null
  const { x, y } = node.internals.positionAbsolute
  const [w, h] = [node.measured.width ?? 0, node.measured.height ?? 0]
  const end = { x: source ? x + w : x, y: y + h / 2 }
  const [path] = source
    ? getBezierPath({ sourceX: end.x, sourceY: end.y, sourcePosition: Position.Right, targetX: to.x, targetY: to.y, targetPosition: Position.Left })
    : getBezierPath({ sourceX: to.x, sourceY: to.y, sourcePosition: Position.Right, targetX: end.x, targetY: end.y, targetPosition: Position.Left })
  return (
    <ViewportPortal>
      <svg className="cr-pending-link"><path d={path} /></svg>
    </ViewportPortal>
  )
}
