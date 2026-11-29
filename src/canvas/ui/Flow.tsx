import { ReactFlow, useReactFlow, type ReactFlowProps } from '@xyflow/react'
import { useEffect, useMemo, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { selectedIds } from '../derived'
import { GenPanel } from '../../generation/ui/GenPanel'
import { isEdit, useReel, type ReelNode } from '../store'
import { useTool } from '../../tools/mode'
import { GroupToolbar } from './GroupTools'
import { NodeTools } from './NodeTools'
import { promptable } from './promptable'
import { SelectionToolbar } from './SelectionToolbar'
import { useUi } from './uiState'
import { useCameraMotion } from './useCameraMotion'
import { useCulling } from './useCulling'
import { useZoomStepSync } from './useZoomStep'

const TOOLBAR_ROOM = 140

type Props = Omit<ReactFlowProps<ReelNode>, 'nodes' | 'edges' | 'onNodesChange' | 'onEdgesChange'> & { children?: ReactNode }

export function Flow({ children, ...props }: Props) {
  const { nodes, edges, onNodesChange, onEdgesChange } = useReel(useShallow((s) => ({ nodes: s.nodes, edges: s.edges, onNodesChange: s.onNodesChange, onEdgesChange: s.onEdgesChange })))
  const hideEdges = useUi((s) => s.hideEdges)
  const shown = useMemo(() => (hideEdges ? edges.map((e) => ({ ...e, hidden: true })) : edges), [edges, hideEdges])
  useCulling()
  useCameraMotion()
  useZoomStepSync()
  return (
    <ReactFlow nodes={nodes} edges={shown} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} {...props}>
      {children}
    </ReactFlow>
  )
}

function SingleTools({ id, editing }: { id: string; editing: string | null }) {
  const node = useReel((s) => s.nodes.find((n) => n.id === id))
  const toolNode = useTool((s) => s.node)
  if (!node) return null
  if (node.type === 'group') return <GroupToolbar node={node} />
  if (node.id === editing) return null
  return (
    <>
      {promptable(node) && toolNode !== node.id && <GenPanel node={node} />}
      {!isEdit(node) && <NodeTools node={node} />}
    </>
  )
}

function ManyTools() {
  const selected = useReel(useShallow((s) => s.nodes.filter((n) => n.selected)))
  return <SelectionToolbar nodes={selected} />
}

function useRevealSingle(focusId: string | null) {
  const rf = useReactFlow()
  useEffect(() => {
    if (!focusId) return
    const timer = setTimeout(() => {
      const node = rf.getInternalNode(focusId)
      if (!node?.measured.width || !node.measured.height) return
      const { x, y, zoom } = rf.getViewport()
      const { x: nx, y: ny } = node.internals.positionAbsolute
      const [w, h] = [node.measured.width, node.measured.height]
      const left = nx * zoom + x
      const top = ny * zoom + y
      if (left >= 0 && top >= TOOLBAR_ROOM && left + w * zoom <= innerWidth && top + h * zoom <= innerHeight) return
      void rf.setCenter(nx + w / 2, ny + h / 2 + 120 / zoom, { zoom, duration: 300 })
    }, 60)
    return () => clearTimeout(timer)
  }, [focusId, rf])
}

export function SelectionOverlays({ editing }: { editing: string | null }) {
  const ids = useReel(useShallow((s) => selectedIds(s.nodes)))
  useRevealSingle(ids.length === 1 ? ids[0] : null)
  if (ids.length === 1) return <SingleTools id={ids[0]} editing={editing} />
  if (ids.length > 1 && !editing) return <ManyTools />
  return null
}
