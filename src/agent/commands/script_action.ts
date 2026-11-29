import { isKind, useReel, type NodeOf } from '../../canvas/store'
import { prepareAssets } from '../../script/assetGen'
import { shotKey, shotNode } from '../../script/script'
import { generateShots, generateShotVideos, generateVoiceovers, startAfterAssets } from '../../script/scriptBatch'
import { nodeOf, type Args } from '../command'

export default async (args: Args) => {
  const node = nodeOf(args.id)
  if (!isKind(node, 'script') || !node.data.script) throw new Error('this script node has no shots yet')
  const { shots } = node.data.script
  const action = String(args.action)
  const missing = (n: NodeOf<'script'>, kind: 'shot' | 'video', keys?: string[]) => keys ?? shots.filter((s) => !shotNode(useReel.getState().nodes, n.id, s, kind)).map(shotKey)
  const actions: Record<string, (n: NodeOf<'script'>, keys?: string[]) => string[] | Promise<string[]>> = {
    prepare_assets: (n) => prepareAssets(n),
    generate_shots: (n, keys) => startAfterAssets(n.id, generateShots(n, missing(n, 'shot', keys))),
    generate_videos: (n, keys) => startAfterAssets(n.id, generateShotVideos(n, missing(n, 'video', keys))),
    generate_voiceovers: generateVoiceovers,
  }
  if (!actions[action]) throw new Error(`unknown action ${action}`)
  const keys = args.shots == null ? undefined : (args.shots as unknown[]).map((v) => {
    const shot = shots.find((s) => shotKey(s) === String(v) || s.number === Number(v))
    if (!shot) throw new Error(`no shot ${JSON.stringify(v)}; use shot numbers or keys from the script`)
    return shotKey(shot)
  })
  return { created: await actions[action](node, keys) }
}
