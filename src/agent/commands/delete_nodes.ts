import { useReel } from '../../canvas/store'
import { nodeOf, type Args } from '../command'

export default (args: Args) => {
  const ids = new Set((args.ids ?? []).map((id: string) => nodeOf(id).id))
  const { nodes, edges, setGraph } = useReel.getState()
  const gone = new Set(nodes.filter((n) => ids.has(n.id) || (n.parentId && ids.has(n.parentId))).map((n) => n.id))
  setGraph(nodes.filter((n) => !gone.has(n.id)), edges.filter((e) => !gone.has(e.source) && !gone.has(e.target)))
  return { deleted: [...gone] }
}
