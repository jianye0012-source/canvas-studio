import { create } from 'zustand'

import { shortId } from '../platform/id'
import { defaultVideoResolution } from '../generation/defaults'
import { kindNode, useReel } from '../canvas/store'
import type { TextItem } from '../timeline/model'

type VersionSource = 'keyframe' | 'design' | 'motion' | 'text' | 'layer' | 'adjust'

export interface OpeningVersion {
  id: string
  created: number
  source: VersionSource
  kind: 'image' | 'video'
  url: string
  base?: string
  origin?: number
  title?: string
  preset?: string
  first?: string
  /** The video resolution a motion title runs at. */
  resolution?: string
  status?: 'loading' | 'failed'
  job?: string
  result?: string
  error?: string
  split?: { status: 'loading' | 'failed'; job?: string; result?: string; error?: string }
  scene?: { layers: OpeningLayer[]; dirty: boolean }
}

export interface OpeningLayer { id: string; url: string; box: [number, number, number, number]; dx: number; dy: number; scale: number; rotation: number; flipX: boolean; flipY: boolean; z: number }

export interface Opening { title: string; keyframeSec: number; versions: OpeningVersion[] }

export interface Overlay { color: string; opacity: number }

export type Tab = 'design' | 'motion'
export type EditTool = 'select' | 'text' | 'layer' | 'adjust'

interface EditorState {
  nodeId: string | null
  video: string
  duration: number
  step: 'keyframe' | 'editor'
  recapture: number | null
  keyframeSec: number
  title: string
  tool: EditTool
  tab: Tab | null
  selected: string | null
  designPreset: string
  motionPreset: string
  blend: boolean
  segment: number | null
  motionRef: string | null
  texts: TextItem[]
  activeText: string | null
  overlay: Overlay | null
  draftOf: string | null
  resolution: string
}

const IDLE: EditorState = {
  nodeId: null, video: '', duration: 0, step: 'keyframe', recapture: null, keyframeSec: 0, title: '', tool: 'select', tab: null, selected: null,
  designPreset: 'default', motionPreset: 'default', blend: false, segment: null, motionRef: null, texts: [], activeText: null, overlay: null, draftOf: null, resolution: '',
}

export const useOpening = create<EditorState>(() => IDLE)

const NO_OPENING: Opening = Object.freeze({ title: '', keyframeSec: 0, versions: Object.freeze([]) as unknown as OpeningVersion[] })

export const openingOf = (nodeId: string): Opening => kindNode(nodeId, 'video')?.data.opening ?? NO_OPENING

export function editOpening(fn: (o: Opening) => Opening) {
  const { nodeId, title, keyframeSec } = useOpening.getState()
  if (!nodeId) return
  useReel.getState().patch(nodeId, { opening: fn({ ...openingOf(nodeId), title, keyframeSec }) })
}

const newest = (vs: OpeningVersion[]) => [...vs].sort((a, b) => b.created - a.created)[0]

export const stripOf = (vs: OpeningVersion[]) => vs.filter((v) => v.source !== 'keyframe').sort((a, b) => a.created - b.created)

export const isReady = (v?: OpeningVersion | null) => !!v && !v.status && !!v.url

export function openEditor(nodeId: string, video: string) {
  const o = openingOf(nodeId)
  const last = newest(stripOf(o.versions)) ?? newest(o.versions)
  useOpening.setState({
    ...IDLE, nodeId, video, title: o.title, keyframeSec: o.keyframeSec, step: o.versions.length ? 'editor' : 'keyframe', selected: last?.id ?? null, resolution: defaultVideoResolution(),
  })
}

export const closeEditor = () => useOpening.setState(IDLE)

export function addVersion(part: Omit<OpeningVersion, 'id' | 'created'>, select = true): OpeningVersion {
  const v: OpeningVersion = { ...part, id: shortId(), created: Date.now() }
  editOpening((o) => ({ ...o, versions: [v, ...o.versions] }))
  if (select) selectVersion(v.id)
  return v
}

export function updateVersion(nodeId: string, id: string, part: Partial<OpeningVersion>) {
  const o = openingOf(nodeId)
  if (!o.versions.some((v) => v.id === id)) return
  useReel.getState().patch(nodeId, { opening: { ...o, versions: o.versions.map((v) => (v.id === id ? { ...v, ...part } : v)) } })
}

export function removeVersion(id: string) {
  const { nodeId, selected, draftOf } = useOpening.getState()
  if (!nodeId) return
  const gone = openingOf(nodeId).versions.find((v) => v.id === id)
  editOpening((o) => ({ ...o, versions: o.versions.filter((v) => v.id !== id) }))
  if (draftOf === id) useOpening.setState({ draftOf: null, texts: [], overlay: null })
  if (selected !== id) return
  const left = openingOf(nodeId).versions.filter(isReady)
  useOpening.setState({ selected: (left.find((v) => v.kind === 'image' && v.url === gone?.base) ?? newest(stripOf(left)) ?? newest(left))?.id ?? null })
}

export function selectVersion(id: string | null) {
  const s = useOpening.getState()
  const v = s.nodeId && id ? openingOf(s.nodeId).versions.find((x) => x.id === id) : undefined
  useOpening.setState({
    selected: id, tool: 'select', activeText: null, motionRef: null,
    tab: v?.source === 'keyframe' ? s.tab : null,
    ...(s.draftOf ? {} : { texts: [], overlay: null }),
  })
}

export function currentVersion(s: EditorState = useOpening.getState()): OpeningVersion | null {
  return s.nodeId && s.selected ? openingOf(s.nodeId).versions.find((v) => v.id === s.selected) ?? null : null
}

export function stageVersion(s: EditorState = useOpening.getState()): OpeningVersion | null {
  const cur = currentVersion(s)
  return cur && cur.source !== 'keyframe' ? cur : s.nodeId ? stripOf(openingOf(s.nodeId).versions)[0] ?? null : null
}

export const currentTab = (s: EditorState = useOpening.getState()): Tab => s.tab ?? (currentVersion(s)?.source === 'motion' ? 'motion' : 'design')

export function keyframeUrl(s: EditorState = useOpening.getState()) {
  return s.nodeId ? newest(openingOf(s.nodeId).versions.filter((v) => v.source === 'keyframe'))?.url ?? '' : ''
}

export function setTab(tab: Tab) {
  const s = useOpening.getState()
  if (currentTab(s) === tab) return
  useOpening.setState({ tab, tool: 'select', activeText: null, motionRef: null, ...(s.draftOf ? {} : { texts: [], overlay: null }) })
}

export const setTool = (tool: EditTool) => useOpening.setState((s) => ({ tool, activeText: tool === 'text' ? s.activeText : null }))

export function enterText() {
  const s = useOpening.getState()
  useOpening.setState(s.draftOf && s.draftOf === s.selected ? { tool: 'text' } : { tool: 'text', texts: [], overlay: null, activeText: null, draftOf: null })
}

export function keepDraft() {
  const s = useOpening.getState()
  useOpening.setState({ tool: 'select', activeText: null, draftOf: s.selected && (s.texts.some((x) => x.text.trim()) || s.overlay) ? s.selected : null })
}

export const clearDraft = () => useOpening.setState({ tool: 'select', activeText: null, texts: [], overlay: null, draftOf: null })

export const hasOpening = (o?: Opening) => !!o?.versions.length
