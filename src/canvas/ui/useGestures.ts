import { useKeyPress, useReactFlow, useStoreApi, type ReactFlowInstance, type XYPosition } from '@xyflow/react'
import { useEffect, useRef, type PointerEvent, type RefObject } from 'react'
import { create } from 'zustand'

import { boxSelection, DEFAULT_GESTURES, gesturesFrom, LEFT_MOUSE_SETTING, WHEEL_SETTING, wheelZoom, type Gestures } from '../../comfyGestures'
import { pasteAt } from '../commands'
import { selectedIds } from '../derived'
import { useReel } from '../store'
import { useUi } from './uiState'

const useComfyNav = create<Gestures>(() => DEFAULT_GESTURES)

const read = async (_id: string) => null

async function loadGestures() {
  const [left, wheel] = await Promise.all([read(LEFT_MOUSE_SETTING), read(WHEEL_SETTING)])
  useComfyNav.setState(gesturesFrom(left, wheel))
}

export function useActiveGestures(): Gestures | null {
  const on = useUi((s) => s.comfyGestures)
  const nav = useComfyNav()
  return on ? nav : null
}

const FIELDS = 'input, textarea, select, [contenteditable]'
const SCROLLS = /auto|scroll/

function ownsWheel(target: Element, root: Element) {
  for (let el: Element | null = target; el && el !== root; el = el.parentElement) {
    if (el.classList.contains('nowheel') || (el === document.activeElement && el.matches(FIELDS))) return true
    const { overflowX, overflowY } = getComputedStyle(el)
    if (SCROLLS.test(overflowY) && el.scrollHeight > el.clientHeight) return true
    if (SCROLLS.test(overflowX) && el.scrollWidth > el.clientWidth) return true
  }
  return false
}

export function gestureKey(e: KeyboardEvent, rf: ReactFlowInstance, at: () => XYPosition): boolean {
  if (!useUi.getState().comfyGestures) return false
  const mod = e.ctrlKey || e.metaKey
  if (mod && e.shiftKey && !e.altKey && e.code === 'KeyV') {
    pasteAt(at(), true)
    return true
  }
  if (mod) return false
  if (e.altKey && (e.code === 'Equal' || e.key === '+')) {
    void rf.zoomIn({ duration: 200 })
    return true
  }
  if (e.altKey && e.code === 'Minus') {
    void rf.zoomOut({ duration: 200 })
    return true
  }
  if (e.altKey || e.key !== '.') return false
  const nodes = selectedIds(useReel.getState().nodes).map((id) => ({ id }))
  void rf.fitView({ duration: 300, padding: 0.15, ...(nodes.length ? { nodes } : {}) })
  return true
}

interface Held { editing: boolean; panning: boolean; space: boolean }

const SAMPLES = 20

function crossed(a: XYPosition, b: XYPosition): Set<string> {
  const [x0, x1, y0, y1] = [Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y)]
  const hit = new Set<string>()
  for (const el of document.querySelectorAll<SVGGElement>('.react-flow__edge')) {
    const path = el.querySelector<SVGPathElement>('.react-flow__edge-path')
    const id = el.dataset.id
    if (!path || !id) continue
    const length = path.getTotalLength()
    for (let i = 0; i <= SAMPLES; i++) {
      const p = path.getPointAtLength((length * i) / SAMPLES)
      if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1) { hit.add(id); break }
    }
  }
  return hit
}

export function useGestures(root: RefObject<HTMLDivElement | null>, { editing, panning, space }: Held) {
  const nav = useActiveGestures()
  const ctrl = useKeyPress(nav ? ['Control', 'Meta'] : null)
  const rf = useReactFlow()
  const flowStore = useStoreApi()
  const before = useRef<{ ids: string[]; mode: 'add' | 'subtract' | null; x: number; y: number }>({ ids: [], mode: null, x: 0, y: 0 })
  const on = !!nav

  useEffect(() => {
    if (!on) return
    const load = () => { if (!document.hidden) void loadGestures() }
    load()
    document.addEventListener('visibilitychange', load)
    return () => document.removeEventListener('visibilitychange', load)
  }, [on])

  const wheels = nav && !editing ? nav.wheel : null
  useEffect(() => {
    const el = root.current
    if (!wheels || space || !el) return
    const wheel = (e: WheelEvent) => {
      const pane = (e.target as Element).closest('.react-flow__renderer')
      if (e.ctrlKey || e.metaKey || !pane || ownsWheel(e.target as Element, pane)) return
      const { x, y, zoom } = rf.getViewport()
      if (wheels === 'pan') {
        if (!e.shiftKey || e.deltaY || !e.deltaX) return
        e.preventDefault()
        e.stopPropagation()
        return void rf.setViewport({ x: x - e.deltaX, y, zoom })
      }
      e.preventDefault()
      const { minZoom, maxZoom } = flowStore.getState()
      const next = wheelZoom(zoom, e, minZoom, maxZoom)
      const box = pane.getBoundingClientRect()
      const [px, py] = [e.clientX - box.left, e.clientY - box.top]
      void rf.setViewport({ x: px - ((px - x) * next) / zoom, y: py - ((py - y) * next) / zoom, zoom: next })
    }
    el.addEventListener('wheel', wheel, { passive: false, capture: true })
    return () => el.removeEventListener('wheel', wheel, { capture: true })
  }, [wheels, space, root, rf, flowStore])

  const zooms = wheels === 'zoom'
  const select = !nav || nav.leftDrag === 'select' || ctrl
  return {
    flow: {
      panOnScroll: !editing && !zooms,
      zoomOnScroll: !editing && !zooms,
      selectionOnDrag: !panning && !editing && select,
      panOnDrag: editing ? false : panning ? true : select ? [1] : [0, 1],
      onSelectionEnd: (e: { clientX: number; clientY: number }) => {
        const { ids, mode, x, y } = before.current
        const { nodes, edges, setGraph } = useReel.getState()
        const boxed = nodes.filter((n) => n.selected && !n.parentId).map((n) => n.id)
        const keep = on && mode ? boxSelection(ids, boxed, mode) : new Set(boxed)
        const links = keep.size ? new Set<string>() : crossed(rf.screenToFlowPosition({ x, y }), rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }))
        setGraph(
          nodes.map((n) => (!!n.selected === keep.has(n.id) ? n : { ...n, selected: keep.has(n.id) })),
          links.size ? edges.map((ed) => ({ ...ed, selected: links.has(ed.id) })) : edges,
        )
      },
    },
    onPointerDownCapture: (e: PointerEvent) => {
      before.current = { ids: selectedIds(useReel.getState().nodes), mode: e.altKey ? 'subtract' : e.shiftKey ? 'add' : null, x: e.clientX, y: e.clientY }
    },
  }
}
