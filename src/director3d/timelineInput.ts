import { useEffect, useRef, type RefObject } from 'react'

import { useTimeline } from './timelineState'

const MAX_ZOOM = 8
const WHEEL_ZOOM = 1.15

interface Wheel { deltaX: number; deltaY: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean }

/** Pixels per second run from the whole timeline fitting the lane up to eight times that. */
export const scaleRange = (fit: number): [number, number] => [fit, fit * MAX_ZOOM]

export const clampScale = (scale: number, [lo, hi]: [number, number]) => Math.min(hi, Math.max(lo, scale))

/** Ctrl/Cmd+wheel zooms; a sideways wheel, Shift+wheel or a wheel with no rows to scroll down pans the time axis. */
export function wheelAction(e: Wheel, scale: number, range: [number, number], rowsOverflow: boolean): { scale: number } | { pan: number } | null {
  const [dx, dy] = [Math.abs(e.deltaX), Math.abs(e.deltaY)]
  if (e.ctrlKey || e.metaKey) return { scale: clampScale(scale * (e.deltaY > 0 ? 1 / WHEEL_ZOOM : WHEEL_ZOOM), range) }
  if (dx > dy) return { pan: e.deltaX }
  return dy > 0 && (e.shiftKey || !rowsOverflow) ? { pan: e.deltaY } : null
}

/** `fit` is the pixels per second that fit the whole timeline in the lane; zooming keeps the playhead where it is on screen. */
export function useWheel(body: RefObject<HTMLDivElement | null>, fit: number) {
  const range = useRef(scaleRange(fit))
  range.current = scaleRange(fit)
  useEffect(() => {
    const el = body.current!
    const wheel = (e: WheelEvent) => {
      const { scale: stored, time, set } = useTimeline.getState()
      const scale = clampScale(stored, range.current)
      const act = wheelAction(e, scale, range.current, el.scrollHeight - el.clientHeight > 1)
      if (!act) return
      e.preventDefault()
      if ('pan' in act) return void (el.scrollLeft += act.pan)
      if (Math.abs(act.scale - scale) < 0.001) return
      const left = el.scrollLeft + time * (act.scale - scale)
      set({ scale: act.scale })
      requestAnimationFrame(() => { el.scrollLeft = left })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [body])
}
