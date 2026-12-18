import { Handle, Position } from '@xyflow/react'
import type { CSSProperties, ReactNode } from 'react'

import { ShotNo } from '../script/ui/ShotNo'
import type { ReelNode } from '../canvas/store'
import { openHandleMenu } from '../canvas/handleMenu'
import { KIND_ICONS } from '../ui/icons'
import { JobRing } from './JobStatus'
import { useLinkHover } from '../canvas/ui/LinkFeedback'
import { NodeName } from './NodeName'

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
  const Icon = KIND_ICONS[node.type!]
  const link = useLinkHover((s) => (s.target === node.id ? (s.invalid ? 'is-link-invalid' : 'is-link-target') : s.blocked.includes(node.id) ? 'is-link-blocked' : ''))
  const tilt = useLinkHover((s) => (s.target === node.id && !s.invalid ? s.tilt.join(',') : ''))
  const [rx, ry] = tilt ? tilt.split(',') : []
  const style = tilt ? ({ transform: `perspective(800px) rotateX(${rx}deg) rotateY(${ry}deg)` } as CSSProperties) : undefined
  return (
    <div className={`cr-node${node.selected ? ' is-selected' : ''}${link ? ` ${link}` : ''}`} style={style}>
      <div className="cr-node-title" style={{ width }}>
        <Icon size={14} />
        <NodeName node={node} />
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
