import { useReactFlow, type ReactFlowInstance } from '@xyflow/react'
import { useEffect, type RefObject } from 'react'

const EDGE = 8
const SETTLE_MS = 350

/** Keeps `el` (a panel docked under a node) clear of the bottom toolbar and the window edge by panning the canvas, never zooming. */
function keepInView(el: Element, flow: ReactFlowInstance): () => void {
  const fit = () => {
    const r = el.getBoundingClientRect()
    const bar = document.querySelector('.cr-toolbar')?.getBoundingClientRect()
    const limit = (bar && bar.top > innerHeight / 2 ? bar.top : innerHeight) - EDGE
    const top = (document.querySelector('.cr-topbar')?.getBoundingClientRect().bottom ?? 0) + EDGE
    const up = Math.min(r.bottom - limit, r.top - top)
    if (up > 1) {
      const { x, y, zoom } = flow.getViewport()
      void flow.setViewport({ x, y: y - up, zoom }, { duration: 200 })
    }
  }
  const observer = new ResizeObserver(fit)
  observer.observe(el)
  // a panel docked to a node gets its place a moment after it mounts, which no resize reports
  const settled = setTimeout(fit, SETTLE_MS)
  return () => {
    observer.disconnect()
    clearTimeout(settled)
  }
}

/** Pans the canvas so a panel docked under a node is not hidden under the bottom toolbar or past the window edge. */
export function usePanIntoView(ref: RefObject<HTMLElement | null>, on: boolean) {
  const flow = useReactFlow()
  useEffect(() => (on && ref.current ? keepInView(ref.current, flow) : undefined), [ref, on, flow])
}

/** The same for an element that mounts after its owner (the node toolbar of a newly selected node), given once it exists. */
export function usePanElementIntoView(el: Element | null | undefined, on: boolean) {
  const flow = useReactFlow()
  useEffect(() => (on && el ? keepInView(el, flow) : undefined), [el, on, flow])
}
