import { deriveOp } from '../../canvas/derive'
import { placeNode } from '../../canvas/placement'
import { useReel } from '../../canvas/store'
import { run } from '../../generation/jobs'
import { agentOp } from '../../tools/ops'
import { nodeOf, type Args } from '../command'

export default (args: Args) => {
  const source = nodeOf(args.id)
  const [op, kind, label, links] = agentOp(String(args.tool), args.params ?? {})
  const linked = links.map(nodeOf)
  const id = deriveOp(source, op, label ?? [`bot.tool.${args.tool}`], kind, !linked.length)
  for (const node of linked) useReel.getState().link(node.id, id)
  if (args.prompt) useReel.getState().patch(id, { prompt: String(args.prompt) })
  if (linked.length) void run(id)
  const at = placeNode(id, { near: source })
  return { id, x: at.x, y: at.y }
}
