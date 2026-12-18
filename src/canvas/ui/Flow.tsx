import { ReactFlow, type ReactFlowProps } from '@xyflow/react'
import { useMemo, type ReactNode } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { selectedIds } from '../derived'
import { GenPanel } from '../../generation/ui/GenPanel'
import { isEdit, useReel, type ReelNode } from '../store'
import { useOutpaintView } from '../../tools/image/ui/Outpaint'
import { useTool } from '../../tools/mode'
import { AlignGuides, useAlignedDrag } from './AlignGuides'
import { GroupToolbar } from './GroupTools'
import { NodeTools } from './NodeTools'
import { promptable } from './promptable'
import { SelectionFrame } from './SelectionFrame'
import { SelectionToolbar } from './SelectionToolbar'
import { useUi } from './uiState'
import { useCameraMotion } from './useCameraMotion'
import { useCulling } from './useCulling'
import { useZoomStepSync } from './useZoomStep'

type Props = Omit<ReactFlowProps<ReelNode>, 'nodes' | 'edges' | 'onNodesChange' | 'onEdgesChange'> & { children?: ReactNode }

export function Flow({ children, ...props }: Props) {
  const { nodes, edges, onNodesChange, onEdgesChange } = useReel(useShallow((s) => ({ nodes: s.nodes, edges: s.edges, onNodesChange: s.onNodesChange, onEdgesChange: s.onEdgesChange })))
  const onNodesAligned = useAlignedDrag(onNodesChange)
  useOutpaintView()
  const hideEdges = useUi((s) => s.hideEdges)
  const shown = useMemo(() => (hideEdges ? edges.map((e) => ({ ...e, hidden: true })) : edges), [edges, hideEdges])
  useCulling()
  useCameraMotion()
  useZoomStepSync()
  return (
    <ReactFlow nodes={nodes} edges={shown} onNodesChange={onNodesAligned} onEdgesChange={onEdgesChange} {...props}>
      {children}
      <AlignGuides />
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
      {promptable(node) && toolNode !== node.id && !node.dragging && <GenPanel node={node} />}
      {!isEdit(node) && <NodeTools node={node} />}
    </>
  )
}

function ManyTools() {
  const selected = useReel(useShallow((s) => s.nodes.filter((n) => n.selected)))
  return <><SelectionToolbar nodes={selected} /><SelectionFrame nodes={selected} /></>
}

export function SelectionOverlays({ editing }: { editing: string | null }) {
  const ids = useReel(useShallow((s) => selectedIds(s.nodes)))
  if (ids.length === 1) return <SingleTools id={ids[0]} editing={editing} />
  if (ids.length > 1 && !editing) return <ManyTools />
  return null
}
