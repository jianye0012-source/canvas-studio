import { placeNode } from '../../canvas/placement'
import { useReel } from '../../canvas/store'
import { VIDEO_RATIOS } from '../../generation/models'
import { scriptFrom } from '../../script/script'
import { viewportCenter, type Args } from '../command'

export default (args: Args) => {
  const script = scriptFrom(args)
  if (args.aspect_ratio != null) {
    if (!VIDEO_RATIOS.includes(String(args.aspect_ratio))) throw new Error(`aspect_ratio must be one of ${VIDEO_RATIOS.join(', ')}`)
    script.ratio = String(args.aspect_ratio)
  }
  const given = args.x != null && args.y != null ? { x: Number(args.x), y: Number(args.y) } : viewportCenter()
  const id = useReel.getState().addNode('script', given, { script, name: script.title || undefined })
  const at = placeNode(id, { at: given })
  return { id, shots: script.shots.length, x: at.x, y: at.y }
}
