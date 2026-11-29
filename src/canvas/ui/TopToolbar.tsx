import { NodeToolbar, Position, type NodeToolbarProps } from '@xyflow/react'

import { useBelowTopBar } from './belowTopBar'

/** A toolbar above a node that stays below the canvas top bar when the node sits near the top of the view. */
export function TopToolbar({ children, ...props }: Omit<NodeToolbarProps, 'position'>) {
  const marker = useBelowTopBar()
  return (
    <NodeToolbar position={Position.Top} {...props}>
      {children}
      <span ref={marker} hidden />
    </NodeToolbar>
  )
}
