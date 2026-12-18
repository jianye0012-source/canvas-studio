import { useRef, useState, type PointerEvent } from 'react'

export interface Rect { left: number; top: number; width: number; height: number }

const START_PX = 5

const boxOf = (a: { x: number; y: number }, b: { x: number; y: number }): Rect =>
  ({ left: Math.min(a.x, b.x), top: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) })

const meets = (a: Rect, b: DOMRect) => a.left < b.right && a.left + a.width > b.left && a.top < b.bottom && a.top + a.height > b.top

export function useMarquee(on: boolean, picked: string[], setPicked: (srcs: string[]) => void) {
  const start = useRef<{ x: number; y: number; base: string[] } | null>(null)
  const dragged = useRef(false)
  const [box, setBox] = useState<Rect | null>(null)
  const down = (e: PointerEvent<HTMLElement>) => {
    if (!on || e.button !== 0 || (e.target as HTMLElement).closest('button')) return
    start.current = { x: e.clientX, y: e.clientY, base: picked }
    dragged.current = false
  }
  const move = (e: PointerEvent<HTMLElement>) => {
    const s = start.current
    if (!s) return
    if (!dragged.current && Math.hypot(e.clientX - s.x, e.clientY - s.y) < START_PX) return
    if (!dragged.current) e.currentTarget.setPointerCapture(e.pointerId)
    dragged.current = true
    const rect = boxOf(s, { x: e.clientX, y: e.clientY })
    setBox(rect)
    const hit = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-src]')].filter((el) => meets(rect, el.getBoundingClientRect())).map((el) => el.dataset.src!)
    setPicked([...new Set([...s.base, ...hit])])
  }
  const up = () => {
    start.current = null
    setBox(null)
  }
  const click = (e: { stopPropagation: () => void; preventDefault: () => void }) => {
    if (!dragged.current) return
    dragged.current = false
    e.stopPropagation()
    e.preventDefault()
  }
  return { box, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up, onClickCapture: click } }
}
