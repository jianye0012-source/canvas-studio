import { create } from 'zustand'

import { defaultProvider, useBot } from '../agent/bot'
import { t } from '../platform/i18n'
import { likeOf, modelOf, modelsFor, isSpeech, type ModelDef } from './models'
import { currentOutput, upstream, useReel, type ReelNode } from '../canvas/store'
import { STYLE_TARGETS } from './styleNode'
import { SCORED } from './linkMedia'
import { toast } from '../ui/Toast'

export type RefKind = 'image' | 'video' | 'audio'

export const REF_KINDS: RefKind[] = ['image', 'video', 'audio']

const WRITER_IMAGES = 9

export const useRefNotice = create<{ text: string; at: number }>(() => ({ text: '', at: 0 }))

const notify = (text: string) => useRefNotice.setState({ text, at: Date.now() })

const writerSees = () => useBot.getState().providers.find((p) => p.id === defaultProvider())?.attachments ?? true

const checked = (node: ReelNode) => !node.data.op && node.type !== 'group'

function refLimit(node: ReelNode, kind: RefKind, model = node.data.model): number {
  if (node.type === 'director3d') return kind === 'image' ? 1 : 0
  if ((node.type === 'script' || node.type === 'text') && kind === 'video') return writerSees() ? 1 : 0
  if (node.type === 'text' || node.type === 'script') return kind === 'image' && writerSees() ? WRITER_IMAGES : 0
  if (kind === 'image' && node.type === 'audio' && SCORED.includes(likeOf(model))) return writerSees() ? 1 : 0
  return (modelOf(model)?.refs ?? FALLBACK_REFS[node.type ?? ''])?.[kind] ?? 0
}

/** What a node takes before the channels are loaded, or while its model field is a default that resolves to nothing yet. */
const FALLBACK_REFS: Record<string, Partial<Record<RefKind, number>>> = { image: { image: 9 }, video: { image: 9, video: 3, audio: 3 }, audio: { audio: 1 } }

export function altModel(node: ReelNode, kind: RefKind): ModelDef | undefined {
  if (node.type === 'text' || node.type === 'script' || node.type === 'director3d') return undefined
  if (node.type === 'audio' && kind === 'image') return writerSees() ? modelsFor('audio').find((m) => SCORED.includes(m.id)) : undefined
  const speech = isSpeech(node.data.model)
  return modelsFor(node.type!).find((m) => (m.refs?.[kind] ?? 0) > 0 && isSpeech(m.id) === speech)
}

const asRef = (n: ReelNode, kind: RefKind) => n.type === kind && n.data.op?.type !== 'motion'

export const accepted = (node: ReelNode) => REF_KINDS.filter((k) => !checked(node) || refLimit(node, k) > 0 || altModel(node, k))

export function refBlock(target: ReelNode, kind: RefKind): 'limit' | 'unsupported' | null {
  if (!checked(target)) return null
  const limit = refLimit(target, kind)
  if (upstream(target.id).filter((n) => asRef(n, kind)).length < limit) return null
  return limit ? 'limit' : 'unsupported'
}

export const refRoom = (target: ReelNode, kind: RefKind) => (checked(target)
  ? { used: upstream(target.id).filter((n) => asRef(n, kind)).length, limit: refLimit(target, kind) }
  : { used: 0, limit: Infinity })

export function admitRef(target: ReelNode, kind: RefKind): boolean {
  if (!checked(target)) return true
  const limit = refLimit(target, kind)
  const used = upstream(target.id).filter((n) => asRef(n, kind)).length
  if (used < limit) return true
  if (limit) {
    notify(t('refs.limit', limit))
    return false
  }
  const alt = altModel(target, kind)
  if (!alt) {
    notify(t('refs.unsupported'))
    return false
  }
  useReel.getState().patch(target.id, { model: alt.id })
  notify(t('refs.switched', alt.label))
  return true
}

function admitStyle(to: ReelNode | undefined): boolean {
  const ok = !!to && STYLE_TARGETS.includes(to.type!) && !to.data.op
  if (!ok) notify(t('p2.styleTarget'))
  return ok
}

export function loops(source: string, target: string): boolean {
  const { nodes, edges } = useReel.getState()
  if (edges.some((e) => e.source === target && e.target === source)) return true
  if (nodes.find((n) => n.id === source)?.type === 'memo') return false
  const seen = new Set<string>()
  const todo = [target]
  while (todo.length) {
    const id = todo.pop()!
    if (id === source) return true
    if (seen.has(id)) continue
    seen.add(id)
    for (const e of edges) if (e.source === id) todo.push(e.target)
  }
  return false
}

export function admitLink(source: string, target: string): boolean {
  const { nodes, edges, setGraph } = useReel.getState()
  const from = nodes.find((n) => n.id === source)
  const to = nodes.find((n) => n.id === target)
  if (loops(source, target)) {
    toast(t('refs.loop'), true)
    return false
  }
  if (to?.type === 'style') return false
  if (from?.type === 'style') return admitStyle(to)
  const kind = from?.type as RefKind
  if (!from || !to || !REF_KINDS.includes(kind) || !asRef(from, kind) || edges.some((e) => e.source === source && e.target === target)) return true
  const at = useRefNotice.getState().at
  const ok = admitRef(to, kind)
  if (useRefNotice.getState().at !== at) setGraph(useReel.getState().nodes.map((n) => ({ ...n, selected: n.id === target })), useReel.getState().edges)
  return ok
}

export function unusedRefs(node: ReelNode, model = node.data.model): { kind: RefKind; count: number; limit: number }[] {
  if (!checked(node)) return []
  const ups = upstream(node.id)
  return REF_KINDS.map((kind) => ({ kind, count: ups.filter((n) => asRef(n, kind) && currentOutput(n)).length, limit: refLimit(node, kind, model) }))
    .filter(({ count, limit }) => count > limit)
}

export function modelBlock(node: ReelNode, model: string): string | null {
  const over = unusedRefs(node, model)
  if (!over.length) return null
  return node.type === 'audio' ? t('refs.modelBlocked') : t('refs.modelUnsupported', over.map((o) => t(`refs.kind.${o.kind}`)).join(t('refs.kindJoin')))
}
