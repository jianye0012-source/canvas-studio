import type { Edge } from '@xyflow/react'

import { cloneModel, type Kind } from '../generation/models'
import { defaultSettings, REQUIRED } from '../generation/settings'
import { edgeId, GROUP_Z, withData, type Project, type ReelNode } from './store'

type Raw = Record<string, any>

const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? v as Raw : {})
const num = (v: unknown, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)
const text = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '')
const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

function settingsOf(kind: Kind, raw: unknown) {
  const s = obj(raw)
  if (!(kind in REQUIRED)) return s
  const base: Raw = defaultSettings(kind)
  const missing = (REQUIRED[kind] as string[]).filter((k) => typeof s[k] !== typeof base[k])
  return { ...s, ...Object.fromEntries(missing.map((k) => [k, base[k]])) }
}

function node(raw: unknown, i: number): ReelNode {
  const n = obj(raw)
  const d = obj(n.data)
  const type = (text(n.type) || 'text') as Kind
  const position = obj(n.position)
  return {
    ...n,
    id: text(n.id) || `n-${i}`,
    type,
    ...(type === 'group' ? { zIndex: GROUP_Z } : {}),
    position: { x: num(position.x), y: num(position.y) },
    data: {
      ...d,
      name: text(d.name),
      prompt: text(d.prompt),
      model: text(d.model),
      settings: settingsOf(type, d.settings),
      outputs: strings(d.outputs),
      current: num(d.current),
      text: text(d.text),
      job: typeof obj(d.job).id === 'string' ? d.job : null,
      error: text(d.error),
    },
  } as ReelNode
}

const edge = (raw: unknown): Edge[] => {
  const e = obj(raw)
  return typeof e.source === 'string' && typeof e.target === 'string' ? [{ ...e, id: text(e.id) || edgeId(e.source, e.target), source: e.source, target: e.target }] : []
}

function normalize(raw: unknown): Project {
  const p = obj(raw)
  const view = obj(p.viewport)
  return {
    ...p,
    name: text(p.name),
    nodes: (Array.isArray(p.nodes) ? p.nodes : []).flatMap((n, i) => (n && typeof n === 'object' ? [node(n, i)] : [])),
    edges: (Array.isArray(p.edges) ? p.edges : []).flatMap(edge),
    viewport: { x: num(view.x), y: num(view.y), zoom: num(view.zoom, 1) || 1 },
  }
}

const withCloneModel = (p: Project): Project => ({ ...p, nodes: p.nodes.map((n) => (n.data.model === '@speech' ? withData(n, { model: cloneModel('@speech') }) : n)) })

export const parseProject = (raw: unknown): Project => withCloneModel(normalize(raw))
