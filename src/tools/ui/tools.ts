import type { ComponentType, ReactNode } from 'react'
import type { Label } from '../../canvas/derive'

import type { ReelNode } from '../../canvas/store'
import { t } from '../../platform/i18n'
import { isSvg } from '../../platform/media'
import type { Op, ToolOps } from '../ops'
import type { Item } from './Bar'
import { block } from './items'

export type BarKind = 'image' | 'video' | 'audio'

export interface ToolProps { node: ReelNode; src: string }

export interface BarCtx extends ToolProps {
  dims: [number, number] | null
  meta: [number, number, number]
  audio: boolean | null
  running: string[]
  open: (tool: string) => void
  derive: (op: Op, name: Label, start?: boolean) => string
  show: (overlay: ReactNode) => void
}

export interface Entry {
  bar: BarKind
  slot: string
  order: number
  primary?: true
  vector?: true
  item: (c: BarCtx) => Item | null
}

export interface Mode {
  panel?: ComponentType<ToolProps>
  bar?: ComponentType<ToolProps>
  top?: ComponentType<ToolProps> | null
  layer?: ComponentType<ToolProps>
  bottom?: true
  exit?: (node: ReelNode, src: string) => unknown
}

export interface ToolDef {
  op?: { type: keyof ToolOps }
  entries?: Entry[]
  modes?: Record<string, Mode>
  card?: ComponentType<{ node: ReelNode }>
}

const defs = Object.values(import.meta.glob<ToolDef>('../*/*/index.tsx', { eager: true, import: 'default' }))

export const MODES: Record<string, Mode> = Object.assign({}, ...defs.map((d) => d.modes))

const ENTRIES = defs.flatMap((d) => d.entries ?? []).sort((a, b) => a.order - b.order)

const entriesIn = (bar: BarKind, slot: string) => ENTRIES.filter((e) => e.bar === bar && e.slot === slot)

export const onVector = (src: string, shown: [Entry, Item][]): [Entry, Item][] => (isSvg(src) ? shown.map(([e, item]) => [e, e.vector ? item : { ...item, ...block(t('tb.svgRaster')) }]) : shown)

export const itemsIn = (bar: BarKind, slot: string, ctx: BarCtx) => onVector(ctx.src, entriesIn(bar, slot).flatMap((e): [Entry, Item][] => {
  const item = e.item(ctx)
  return item ? [[e, item]] : []
}))

export const CARDS: Record<string, ComponentType<{ node: ReelNode }>> = Object.fromEntries(defs.flatMap((d) => (d.op && d.card ? [[d.op.type, d.card]] : [])))
