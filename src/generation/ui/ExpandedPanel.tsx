import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'

import { useReel, type ReelNode } from '../../canvas/store'

export const useExpanded = create<{ node: string | null }>(() => ({ node: null }))

export const toggleExpanded = (id: string) => useExpanded.setState((s) => ({ node: s.node === id ? null : id }))

const EDGES = ['n', 's', 'w', 'e', 'nw', 'ne', 'sw', 'se']
const MIN: [number, number] = [660, 360]

export function fitPanel(dir: string, start: [number, number], dx: number, dy: number, max: [number, number]): [number, number] {
  const w = start[0] + (dir.includes('e') ? 2 * dx : dir.includes('w') ? -2 * dx : 0)
  const h = start[1] + (dir.includes('s') ? 2 * dy : dir.includes('n') ? -2 * dy : 0)
  return [Math.round(Math.min(max[0], Math.max(MIN[0], w))), Math.round(Math.min(max[1], Math.max(MIN[1], h)))]
}

export function ExpandedPanel({ node, children }: { node: ReelNode; children: ReactNode }) {
  const [size, setSize] = useState<[number, number]>(node.data.panelSize ?? [800, 600])
  const grip = useRef<{ dir: string; x: number; y: number; start: [number, number] } | null>(null)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) useExpanded.setState({ node: null }) }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      if (useExpanded.getState().node === node.id) useExpanded.setState({ node: null })
    }
  }, [node.id])
  const down = (dir: string) => (e: PointerEvent) => {
    e.preventDefault()
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    grip.current = { dir, x: e.clientX, y: e.clientY, start: size }
  }
  const move = (e: PointerEvent) => {
    const g = grip.current
    if (g) setSize(fitPanel(g.dir, g.start, e.clientX - g.x, e.clientY - g.y, [Math.floor(innerWidth * 0.9), Math.floor(innerHeight * 0.9)]))
  }
  const up = () => {
    if (!grip.current) return
    grip.current = null
    useReel.getState().patch(node.id, { panelSize: size })
  }
  return createPortal(
    <div className="cr-dialog-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) useExpanded.setState({ node: null }) }}>
      <div className="cr-gen cr-gen-big nodrag nopan nowheel" style={{ width: size[0], height: size[1] }}>
        {children}
        {EDGES.map((dir) => <i key={dir} className={`cr-gen-grip is-${dir}`} onPointerDown={down(dir)} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />)}
      </div>
    </div>,
    document.body,
  )
}
