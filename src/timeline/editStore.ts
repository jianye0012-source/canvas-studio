import { create } from 'zustand'

import { isEdit, nodeById, useReel } from '../canvas/store'
import { agentBusy } from './aiModes'
import { emptyTimeline, type Timeline } from './model'

const HISTORY = 10
const SNAP_KEY = 'comfyreel.timelineSnap'
const MERGE_MS = 1000
const TOAST_MS = 2000

let lastMerge = { key: '', at: 0 }
let toastTimer = 0

type EditPanel = 'clip' | 'transition' | 'text' | 'subtitle' | null

interface EditState {
  nodeId: string | null
  tl: Timeline
  time: number
  playing: boolean
  selected: string[]
  selectedText: string | null
  selectedCut: string | null
  panel: EditPanel
  snap: boolean
  expanded: boolean
  past: Timeline[]
  future: Timeline[]
  toast: string
  notify: (toast: string) => void
  open: (nodeId: string) => void
  close: () => void
  commit: (tl: Timeline, merge?: string) => void
  live: (tl: Timeline) => void
  sync: (tl: Timeline) => void
  undo: () => void
  redo: () => void
  seek: (time: number) => void
  setPlaying: (playing: boolean) => void
  select: (ids: string[]) => void
  selectText: (id: string | null) => void
  selectCut: (id: string) => void
  setPanel: (panel: EditPanel) => void
  toggleSnap: () => void
  toggleExpanded: () => void
}

function loadSnap() {
  try { return localStorage.getItem(SNAP_KEY) === '1' } catch { return false }
}

const save = (nodeId: string | null, tl: Timeline) => {
  if (nodeId && nodeById(nodeId)) useReel.getState().patch(nodeId, { timeline: tl })
}

const known = (tl: Timeline) => new Set([...tl.videoSourceNodeIds, ...tl.audioSourceNodeIds])

function unlinkDropped(nodeId: string | null, from: Timeline, to: Timeline) {
  const keep = known(to)
  const gone = [...known(from)].filter((id) => !keep.has(id))
  if (!nodeId || !gone.length) return
  const { edges, onEdgesChange } = useReel.getState()
  onEdgesChange(edges.filter((e) => e.target === nodeId && gone.includes(e.source)).map((e) => ({ type: 'remove' as const, id: e.id })))
}

function relinkRestored(nodeId: string | null, tl: Timeline) {
  if (!nodeId) return
  const { edges, link } = useReel.getState()
  for (const id of known(tl)) if (nodeById(id) && !edges.some((e) => e.source === id && e.target === nodeId)) link(id, nodeId)
}

export const useEdit = create<EditState>((set, get) => ({
  nodeId: null,
  tl: emptyTimeline(),
  time: 0,
  playing: false,
  selected: [],
  selectedText: null,
  selectedCut: null,
  panel: null,
  snap: loadSnap(),
  expanded: true,
  past: [],
  future: [],
  toast: '',
  notify: (toast) => {
    clearTimeout(toastTimer)
    set({ toast })
    toastTimer = window.setTimeout(() => set({ toast: '' }), TOAST_MS)
  },
  open: (nodeId) => {
    const node = nodeById(nodeId)
    const edit = isEdit(node) ? node : undefined
    if (edit && agentBusy(edit)) return
    const tl = { ...emptyTimeline(), ...edit?.data.timeline }
    set({ nodeId, tl, time: tl.currentTime, playing: false, selected: [], selectedText: null, selectedCut: null, panel: null, expanded: true, past: [], future: [] })
  },
  close: () => {
    const { nodeId, tl, time } = get()
    save(nodeId, { ...tl, currentTime: time })
    set({ nodeId: null, playing: false, selected: [], panel: null })
  },
  commit: (tl, merge) => {
    const { past, tl: prev, nodeId } = get()
    if (tl === prev) return
    const now = Date.now()
    const same = !!merge && merge === lastMerge.key && now - lastMerge.at < MERGE_MS
    lastMerge = { key: merge ?? '', at: now }
    set({ tl, past: same ? past : [...past, prev].slice(-HISTORY), future: [] })
    save(nodeId, tl)
    unlinkDropped(nodeId, prev, tl)
  },
  live: (tl) => set({ tl }),
  sync: (tl) => {
    set({ tl, future: [] })
    save(get().nodeId, tl)
  },
  undo: () => {
    const { past, tl, future, nodeId } = get()
    const prev = past[past.length - 1]
    if (!prev) return
    lastMerge = { key: '', at: 0 }
    set({ tl: prev, past: past.slice(0, -1), future: [tl, ...future] })
    save(nodeId, prev)
    relinkRestored(nodeId, prev)
  },
  redo: () => {
    const { past, tl, future, nodeId } = get()
    const next = future[0]
    if (!next) return
    lastMerge = { key: '', at: 0 }
    set({ tl: next, past: [...past, tl], future: future.slice(1) })
    save(nodeId, next)
    unlinkDropped(nodeId, tl, next)
  },
  seek: (time) => set({ time: Math.max(0, time) }),
  setPlaying: (playing) => set({ playing }),
  select: (selected) => set({ selected, selectedText: null, selectedCut: null }),
  selectText: (selectedText) => set({ selectedText, selected: [], selectedCut: null }),
  selectCut: (selectedCut) => set({ selectedCut, selected: [], selectedText: null, panel: 'transition' }),
  setPanel: (panel) => set({ panel: get().panel === panel ? null : panel }),
  toggleSnap: () => {
    const snap = !get().snap
    set({ snap })
    try { localStorage.setItem(SNAP_KEY, snap ? '1' : '0') } catch { }
  },
  toggleExpanded: () => set({ expanded: !get().expanded }),
}))
