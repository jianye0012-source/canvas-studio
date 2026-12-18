import type { ReelNode } from '../canvas/store'

export type OutKind = 'text' | 'image' | 'video' | 'audio'

export const madeKind = (_def: unknown): OutKind | undefined => undefined

export const isMediaOut = (kind: OutKind | undefined): kind is 'image' | 'video' | 'audio' =>
  kind === 'image' || kind === 'video' || kind === 'audio'

export function outKind(node: ReelNode): OutKind | undefined {
  if (node.type === 'text' || node.type === 'memo') return 'text'
  return node.type === 'image' || node.type === 'video' || node.type === 'audio' ? node.type : undefined
}

export const carriesText = (node: ReelNode) => outKind(node) === 'text'

export const textOf = (node: ReelNode) => (node.type === 'text' || node.type === 'memo' ? node.data.text : '')
