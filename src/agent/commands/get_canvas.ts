import { useReel } from '../../canvas/store'
import { describe, nodeOf, type Args } from '../command'

export default (args: Args) => {
  const { edges, name } = useReel.getState()
  const nodes = args.ids == null ? useReel.getState().nodes : (args.ids as unknown[]).map(nodeOf)
  const ids = new Set(nodes.map((n) => n.id))
  return {
    project: name,
    nodes: nodes.map(describe),
    links: edges.filter((e) => ids.has(e.source) && ids.has(e.target)).map((e) => ({ source: e.source, target: e.target })),
    selection: nodes.filter((n) => n.selected).map((n) => n.id),
  }
}
