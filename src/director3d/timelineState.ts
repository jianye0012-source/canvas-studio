import { create } from 'zustand'

import type { PathShape } from './paths'

export type DrawTool = PathShape | 'pencil' | 'pen'

interface TimelineState {
  time: number
  playing: boolean
  loop: boolean
  autoKey: boolean
  frames: boolean
  fps: 30 | 60
  zoom: number
  height: number
  open: boolean
  collapsed: boolean
  expanded: string[]
  drawing: { targetId: string; tool: 'pencil' | 'pen' } | null
  exporting: number | null
  exportDuration: number | null
  exportAspect: number | null
  set: (patch: Partial<Omit<TimelineState, 'set'>>) => void
}

export const useTimeline = create<TimelineState>((set) => ({
  time: 0,
  playing: false,
  loop: true,
  autoKey: false,
  frames: false,
  fps: 30,
  zoom: 1,
  height: 220,
  open: false,
  collapsed: false,
  expanded: [],
  drawing: null,
  exporting: null,
  exportDuration: null,
  exportAspect: null,
  set,
}))
