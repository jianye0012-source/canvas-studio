import { boundShot, shotKey } from '../script'
import { isKind, useReel, type ReelNode } from '../../canvas/store'
import '../../styles/script.css'

export function ShotNo({ node }: { node: ReelNode }) {
  const n = useReel((s) => {
    const b = boundShot(node.data.scriptRef)
    if (b?.kind !== 'shot' || !node.parentId) return null
    const group = s.nodes.find((g) => g.id === node.parentId)
    const script = s.nodes.find((x) => x.id === b.script)
    if (!isKind(group, 'group') || !group.data.shotNumbers || !isKind(script, 'script')) return null
    return script.data.script?.shots.find((x) => shotKey(x) === b.key)?.number ?? null
  })
  return n === null ? null : <span className="cr-shot-no">{String(n).padStart(2, '0')}</span>
}
