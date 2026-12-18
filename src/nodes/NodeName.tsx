import { useRef, useState } from 'react'

import { shownName } from '../canvas/derive'
import { renameNode } from '../canvas/rename'
import type { ReelNode } from '../canvas/store'

export function NodeName({ node }: { node: ReelNode }) {
  const [editing, setEditing] = useState(false)
  const cancelled = useRef(false)
  const name = shownName(node.data)
  if (!editing) return <span title={name} onDoubleClick={() => { cancelled.current = false; setEditing(true) }}>{name}</span>
  return (
    <input
      className="cr-node-title-input nodrag nopan"
      autoFocus
      defaultValue={name}
      onFocus={(e) => e.currentTarget.select()}
      onBlur={(e) => { if (!cancelled.current) renameNode(node.id, e.target.value.trim()); setEditing(false) }}
      onKeyDown={(e) => {
        e.stopPropagation()
        if (e.key === 'Escape') cancelled.current = true
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur()
      }}
    />
  )
}
