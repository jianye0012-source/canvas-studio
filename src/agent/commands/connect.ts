import { edgeId, useReel } from '../../canvas/store'
import { nodeOf, type Args } from '../command'

const SHAPE = 'links must be a list like [{"source": "<id>", "target": "<id>"}]'

export default (args: Args) => {
  if (!Array.isArray(args.links) || !args.links.length) throw new Error(`${SHAPE}; got ${JSON.stringify(args.links ?? null)}`)
  const pairs: [string, string][] = args.links.map((l: unknown, i: number) => {
    const { source, target } = (l && typeof l === 'object' ? l : {}) as Args
    if (typeof source !== 'string' || typeof target !== 'string') throw new Error(`links[${i}] needs source and target node ids; ${SHAPE}; got ${JSON.stringify(l)}`)
    return [nodeOf(source).id, nodeOf(target).id]
  })
  const { link, edges, nodes, setGraph } = useReel.getState()
  if (args.remove) {
    const drop = new Set(pairs.map(([s, d]) => edgeId(s, d)))
    setGraph(nodes, edges.filter((e) => !drop.has(edgeId(e.source, e.target))))
  } else for (const [s, d] of pairs) link(s, d)
  return { links: pairs.length }
}
