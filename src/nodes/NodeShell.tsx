import { Handle, Position } from '@xyflow/react'
import { useState, type ReactNode } from 'react'
import { shownName } from '../canvas/derive'

import { ShotNo } from '../script/ui/ShotNo'
import { useReel, type ReelNode } from '../canvas/store'
import { openHandleMenu } from '../canvas/handleMenu'
import { KIND_ICONS } from '../ui/icons'
import { JobRing } from './JobStatus'

const HandleDot = () => (
  <span className="cr-handle-hit">
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" className="cr-handle-dot">
      <circle cx="10" cy="10" r="9.3" />
      <path d="M10 6.5v7M6.5 10h7" />
    </svg>
  </span>
)

interface Props {
  node: ReelNode
  width: number
  height: number
  info?: string
  source?: boolean
  children: ReactNode
}

export function NodeShell({ node, width, height, info, source, children }: Props) {
  const [editing, setEditing] = useState(false)
  const patch = useReel((s) => s.patch)
  const Icon = KIND_ICONS[node.type!]
  return (
    <div className={`cr-node${node.selected ? ' is-selected' : ''}`}>
      <div className="cr-node-title" style={{ width }}>
        <Icon size={14} />
        {editing ? (
          <input
            className="cr-node-title-input nodrag"
            autoFocus
            defaultValue={shownName(node.data)}
            onBlur={(e) => { const name = e.target.value.trim(); if (name && name !== shownName(node.data)) patch(node.id, { name, nameKey: undefined }); setEditing(false) }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
          />
        ) : (
          <span title={shownName(node.data)} onDoubleClick={() => setEditing(true)}>{shownName(node.data)}</span>
        )}
        {info && <small className="cr-node-info">{info}</small>}
      </div>
      <div className="cr-node-surface" style={{ width, height }}>
        {children}
        <ShotNo node={node} />
      </div>
      {node.data.job && <JobRing job={node.data.job} />}
      {!source && (
        <Handle type="target" position={Position.Left} className="cr-handle cr-handle-left" onClick={(e) => openHandleMenu(node.id, false, { x: e.clientX, y: e.clientY })}>
          <HandleDot />
        </Handle>
      )}
      <Handle type="source" position={Position.Right} className="cr-handle cr-handle-right" onClick={(e) => openHandleMenu(node.id, true, { x: e.clientX, y: e.clientY })}>
        <HandleDot />
      </Handle>
    </div>
  )
}
