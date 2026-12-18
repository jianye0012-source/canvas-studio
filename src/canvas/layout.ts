import { ratioOf } from '../generation/models'
import { isEdit, type ReelNode } from './store'

export const BASE = 350
const MAX_LONG = 622
export const EDIT_WIDTH = 566
export const MEMO_HEIGHT = 220
export const MIN_ZOOM = 0.1
export const STYLE_SIZE = 242
const AUDIO_ROW = 148

export function sizeFor(aspect: number): [number, number] {
  if (aspect >= 1) return [Math.min(MAX_LONG, Math.round(BASE * aspect)), Math.round(Math.min(MAX_LONG, BASE * aspect) / aspect)]
  return [Math.round(BASE * aspect), BASE]
}

export function nodeSize(node: ReelNode, aspect: number | null): [number, number] {
  if (node.type === 'audio') return [BASE, node.data.outputs.length ? AUDIO_ROW * (node.data.clips ? node.data.outputs.length : 1) : BASE]
  if (node.type === 'text') return node.data.size ?? [BASE, BASE]
  if (node.type === 'memo') return node.data.size ?? [BASE, MEMO_HEIGHT]
  if (node.type === 'style') return [STYLE_SIZE, STYLE_SIZE]
  if (isEdit(node)) return [EDIT_WIDTH, BASE]
  return sizeFor(aspect ?? ratioOf(node.data.settings.ratio))
}
