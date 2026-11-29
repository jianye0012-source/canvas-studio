
import { optimizable } from '../../generation/batchOptimize'
import type { ReelNode } from '../store'
import { BatchOptimizeButton } from '../../generation/ui/BatchOptimize'
import { SelectionTools } from './SelectionTools'
import { SkillCreateButton } from '../../skills/ui/SkillSelectionBar'
import { TopToolbar } from './TopToolbar'

export function SelectionToolbar({ nodes }: { nodes: ReelNode[] }) {
  const items = nodes.filter((n) => n.type !== 'group')
  return (
    <TopToolbar nodeId={nodes.map((n) => n.id)} offset={16} isVisible className="cr-nt nodrag nopan nowheel">
      <SelectionTools nodes={nodes} />
      {items.filter(optimizable).length > 1 && <BatchOptimizeButton nodes={items} />}
      {items.length > 1 && <SkillCreateButton nodes={items} />}
    </TopToolbar>
  )
}