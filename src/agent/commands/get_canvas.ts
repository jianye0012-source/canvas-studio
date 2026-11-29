import { useReel } from '../../canvas/store'
import { describe } from '../command'

export default () => {
  const { nodes, edges, name } = useReel.getState()
  return {
    project: name,
    nodes: nodes.map(describe),
    links: edges.map((e) => ({ source: e.source, target: e.target })),
    selection: nodes.filter((n) => n.selected).map((n) => n.id),
  }
}
