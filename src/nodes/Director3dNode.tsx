import type { NodeProps } from '@xyflow/react'

import { openDirector3d } from '../director3d/Host'
import { t } from '../platform/i18n'
import { BASE } from '../canvas/layout'
import type { NodeOf } from '../canvas/store'
import { IconDirector3d } from '../ui/icons'
import { NodeShell } from './NodeShell'
import '../styles/director3d.css'

export function Director3dNode(props: NodeProps<NodeOf<'director3d'>>) {
  const node = props as unknown as NodeOf<'director3d'>
  const open = () => openDirector3d(node.id)
  return (
    <NodeShell node={node} width={BASE} height={BASE}>
      <div className={`d3-node${node.data.cover ? ' has-cover' : ''}`} onDoubleClick={open}>
        {node.data.cover ? <img src={node.data.cover} draggable={false} /> : (
          <div className="d3-node-empty">
            <IconDirector3d size={56} />
            <p>{t('d3.nodeHint')}</p>
          </div>
        )}
        <button className="d3-node-open nodrag" onClick={open}>{t('d3.open')}</button>
      </div>
    </NodeShell>
  )
}
