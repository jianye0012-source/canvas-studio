import type { ReactNode } from 'react'

import { focusOn } from '../../canvas/focus'
import { useReel } from '../../canvas/store'
import { t } from '../../platform/i18n'
import { KIND_ICONS } from '../../ui/icons'

const NODE_ID = /\b([tivasgdmy]-[0-9a-f]{12})\b/g

function NodeChip({ id }: { id: string }) {
  const node = useReel((s) => s.nodes.find((n) => n.id === id))
  if (!node) return <>{id}</>
  const Icon = KIND_ICONS[(node.type ?? 'image') as keyof typeof KIND_ICONS] ?? KIND_ICONS.image
  return (
    <button className="cr-node-chip" title={t('director.locate', node.data.name)} onClick={() => focusOn([id])}>
      <Icon size={12} /><span>{node.data.name}</span>
    </button>
  )
}

/** Node ids the agent left in a reply, shown as chips with the node's name that select it on the canvas. */
export function nodeChips(text: string): ReactNode {
  if (!NODE_ID.test(text)) return text
  NODE_ID.lastIndex = 0
  return text.split(NODE_ID).map((part, i) => (i % 2 ? <NodeChip key={i} id={part} /> : part))
}
