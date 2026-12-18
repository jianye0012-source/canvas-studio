import { shownName } from './derive'
import { swapMention } from './mentions'
import { upstream, useReel, withData } from './store'

export function renameNode(id: string, name: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  const node = nodes.find((n) => n.id === id)
  if (!node || !name || name === shownName(node.data)) return
  const old = node.data.name
  const targets = new Set(edges.filter((e) => e.source === id).map((e) => e.target))
  setGraph(nodes.map((n) => {
    if (n.id === id) return withData(n, { name, nameKey: undefined })
    if (!targets.has(n.id)) return n
    const prompt = swapMention(n.data.prompt, upstream(n.id).map((u) => u.data.name), old, name)
    return prompt === n.data.prompt ? n : withData(n, { prompt })
  }), edges)
}
