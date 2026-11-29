import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { create } from 'zustand'

import { derive } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { splitPrompt } from '../layerSplit'
import type { ReelNode } from '../../../canvas/store'
import { IconList } from './maskIcons'
import { useTool, useUndoKeys } from '../../mode'
import '../../../styles/image-tools.css'

type Rect = { x: number; y: number; w: number; h: number }

interface SelectState {
  boxes: Rect[]
  past: Rect[][]
  future: Rect[][]
  prompt: string
  set: (part: Partial<Omit<SelectState, 'set'>>) => void
}

const HISTORY = 50
const MIN = 12

const useSelect = create<SelectState>((set) => ({ boxes: [], past: [], future: [], prompt: '', set }))

function commit(boxes: Rect[]) {
  const { boxes: now, past, set } = useSelect.getState()
  set({ boxes, past: [...past, now].slice(-HISTORY), future: [] })
}

function undo() {
  const { boxes, past, future, set } = useSelect.getState()
  if (past.length) set({ boxes: past[past.length - 1], past: past.slice(0, -1), future: [...future, boxes] })
}

function redo() {
  const { boxes, past, future, set } = useSelect.getState()
  if (future.length) set({ boxes: future[future.length - 1], future: future.slice(0, -1), past: [...past, boxes] })
}

const same = (a: Rect, b: Rect) => Math.abs(a.x - b.x) < 0.002 && Math.abs(a.y - b.y) < 0.002 && Math.abs(a.w - b.w) < 0.002 && Math.abs(a.h - b.h) < 0.002

export function LayerSelectLayer() {
  const { boxes } = useSelect()
  const root = useRef<HTMLDivElement>(null)
  const start = useRef<[number, number] | null>(null)
  const [drag, setDrag] = useState<Rect | null>(null)
  useEffect(() => {
    useSelect.setState({ boxes: [], past: [], future: [], prompt: '' })
  }, [])
  useUndoKeys(undo, redo)
  const at = (e: PointerEvent): [number, number] => {
    const r = root.current!.getBoundingClientRect()
    return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]
  }
  const rect = ([ax, ay]: [number, number], [bx, by]: [number, number]): Rect => ({ x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) })
  const up = (e: PointerEvent) => {
    if (!start.current) return
    const r = rect(start.current, at(e))
    start.current = null
    setDrag(null)
    const size = root.current!.getBoundingClientRect()
    if (r.w * size.width < MIN || r.h * size.height < MIN || boxes.some((b) => same(b, r))) return
    commit([...boxes, r])
  }
  const pct = (b: Rect) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` })
  return (
    <div
      ref={root}
      className="cr-ls nodrag nopan nowheel"
      onPointerDown={(e) => { if (e.button) return; e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e) }}
      onPointerMove={(e) => { if (start.current) setDrag(rect(start.current, at(e))) }}
      onPointerUp={up}
    >
      {boxes.length > 0 && (
        <svg preserveAspectRatio="none">
          <defs>
            <mask id="cr-ls-holes">
              <rect width="100%" height="100%" fill="white" />
              {boxes.map((b, i) => <rect key={i} x={pct(b).left} y={pct(b).top} width={pct(b).width} height={pct(b).height} fill="black" />)}
            </mask>
          </defs>
          <rect width="100%" height="100%" fill="black" fillOpacity="0.2" mask="url(#cr-ls-holes)" />
        </svg>
      )}
      {!boxes.length && !drag && <div className="cr-me-dim"><span>{t('p2.layers.selectHint')}</span></div>}
      {boxes.map((b, i) => (
        <div key={i} className="cr-ls-box" style={pct(b)} onPointerDown={(e) => e.stopPropagation()} onDoubleClick={() => commit(boxes.filter((_, j) => j !== i))}>
          <span>{t('p2.layers.selection', i + 1)}</span>
        </div>
      ))}
      {drag && <div className="cr-ls-box" style={pct(drag)} />}
    </div>
  )
}

export function LayerSelectPanel({ node }: { node: ReelNode }) {
  const { boxes, prompt, set } = useSelect()
  const close = useTool((s) => s.close)
  const split = () => {
    const coords = boxes.map((b) => [b.x, b.y, b.x + b.w, b.y + b.h].map((v) => Math.round(v * 1000)))
    close()
    derive(node, 'image', { op: { type: 'layers', count: boxes.length ? boxes.length + 1 : 3 }, name: t('p2.layers.outputName', node.data.name), prompt: splitPrompt(prompt.trim(), coords) })
  }
  return (
    <div className="cr-me-panel cr-ls-panel">
      <header>
        <span><IconList />{t('me.content')}</span>
        <small>{boxes.length ? t('p2.layers.count', boxes.length) : ''}</small>
      </header>
      <textarea rows={3} placeholder={t('p2.layers.prompt')} value={prompt} onChange={(e) => set({ prompt: e.target.value })} />
      <footer>
        <button className="cr-me-ghost" onClick={close}>{t('me.cancel')}</button>
        <button className="cr-me-go" onClick={split}>{t('p2.layers.split')}</button>
      </footer>
    </div>
  )
}
