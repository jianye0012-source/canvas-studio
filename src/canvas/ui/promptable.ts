import { isScreenplay } from '../../script/screenplay'
import { isEdit, type ReelNode } from '../store'

export const promptable = (n: ReelNode) => {
  if (isScreenplay(n) || n.type === 'director3d' || n.type === 'memo' || n.type === 'style' || (n.type === 'audio' && n.data.clips)) return false
  if (n.type === 'text' || n.type === 'script' || isEdit(n) || n.data.job || !n.data.outputs.length) return true
  return !!n.data.genKey && !n.data.op
}
