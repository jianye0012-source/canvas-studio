import { isEdit, nodeById, type ReelNode } from '../../canvas/store'
import { canGenerate, notInstalled } from '../../generation/generate'
import { isStarting, run } from '../../generation/jobs'
import { needArgs, nodeOf, type Args } from '../command'

/** Where the result of a run of `node` lands: a smart edit exports into a new video node, every other node into itself. */
function landing(node: ReelNode) {
  if (!isEdit(node)) return { id: node.id, result_node: node.id }
  const target = nodeById(node.id)?.data.job?.target
  return {
    id: node.id, result_node: target,
    note: `exporting; the file lands in a new video node${target ? ` ${target}` : ''} named after this edit, linked from it. wait_nodes on ${node.id} follows the export and returns that node`,
  }
}

export default async (args: Args) => {
  needArgs(args, { ids: 'list of node ids' }, '{"ids": ["<id>"]}')
  const started: string[] = []
  const skipped: { id: string; reason: string; result_node?: string }[] = []
  for (const id of args.ids ?? []) {
    const node = nodeOf(id)
    const target = node.data.job?.target
    if (isStarting(node.id)) skipped.push({ id: node.id, reason: `a run of this node is starting already; wait_nodes on ${node.id} instead of running it again` })
    else if (node.data.job && isEdit(node)) {
      const lands = target ? `; its file lands in ${target}` : ''
      skipped.push({ id: node.id, reason: `an export of this edit is already running${lands}; wait_nodes on ${node.id} instead of exporting again`, ...(target ? { result_node: target } : {}) })
    }
    else if (node.data.job) skipped.push({ id: node.id, reason: 'already running' })
    else if (notInstalled(node).length) skipped.push({ id: node.id, reason: `model files not installed: ${notInstalled(node).join(', ')}` })
    else if (!canGenerate(node)) skipped.push({ id: node.id, reason: 'missing prompt or required inputs' })
    else started.push(node.id)
  }
  await Promise.all(started.map(run))
  return { started, results: started.map((id) => landing(nodeOf(id))), skipped }
}
