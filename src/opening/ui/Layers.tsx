import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'

import { t } from '../../platform/i18n'
import { downloadOpening } from '../jobs'
import { bottomOf, cancelSplit, mergeOpeningLayers, startSplit } from '../layers'
import { addVersion, openingOf, setTool, stageVersion, updateVersion, useOpening, type OpeningLayer, type OpeningVersion } from '../store'
import { useProgress } from '../../generation/progress'
import { useReel } from '../../canvas/store'
import { ask } from '../../ui/ask'
import { IconDownload } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { IconFlipH, IconFlipV, IconRotate, IconSeparate, IconWarn } from './icons'

type Order = 'up' | 'down' | 'top' | 'bottom'
type Drag = { kind: 'move' | 'size'; id: string; x: number; y: number; start: OpeningLayer; cx: number; cy: number }

const ORDER_KEYS: Record<Order, string> = { up: ']', down: '[', top: '⇧]', bottom: '⇧[' }

function useStaged() {
  const nodeId = useOpening((s) => s.nodeId!)
  useReel(() => openingOf(nodeId))
  return { nodeId, v: stageVersion(useOpening.getState()) }
}

function reorder(layers: OpeningLayer[], id: string, to: Order): OpeningLayer[] {
  const bottom = bottomOf(layers)
  const order = [...layers].sort((a, b) => a.z - b.z)
  const at = order.findIndex((l) => l.id === id)
  if (id === bottom || at < 1) return layers
  const next = to === 'top' ? order.length - 1 : to === 'bottom' ? 1 : to === 'up' ? Math.min(order.length - 1, at + 1) : Math.max(1, at - 1)
  const [moved] = order.splice(at, 1)
  order.splice(next, 0, moved)
  return order.map((l, z) => ({ ...l, z }))
}

function Entry({ v, nodeId }: { v: OpeningVersion; nodeId: string }) {
  return (
    <div className="cr-op-layer-card">
      <IconSeparate size={48} />
      <b>{t('op.layerSeparation')}</b>
      <span>{t('op.layerEntryDesc')}</span>
      <button className="cr-op-layer-go" onClick={() => void startSplit(nodeId, v)}>{t('op.layerSplitCta')}</button>
    </div>
  )
}

function Failed({ v, nodeId }: { v: OpeningVersion; nodeId: string }) {
  return (
    <div className="cr-op-layer-card">
      <span className="cr-op-layer-warn"><IconWarn /></span>
      <b>{t('op.layerSplitFailedTitle')}</b>
      {v.split?.error && <span>{v.split.error}</span>}
      <button className="cr-op-layer-go" onClick={() => void startSplit(nodeId, v)}>{t('op.layerResplit')}</button>
    </div>
  )
}

function Splitting({ v, nodeId }: { v: OpeningVersion; nodeId: string }) {
  const progress = useProgress((s) => (v.split?.job ? s[v.split.job] ?? 0 : 0))
  const cancel = async () => {
    if (await ask({ title: t('op.cancelTitle'), message: t('op.cancelMessage'), confirm: t('op.cancelConfirm'), danger: true })) await cancelSplit(nodeId, v)
  }
  return (
    <div className="cr-op-layer-wait">
      <div className="cr-op-pending">
        <span className="cr-op-pending-fill" style={{ width: `${Math.round(progress * 100)}%` }} />
        <span className="cr-op-pending-text">{t('op.layerSplitting')}</span>
        <button onClick={() => void cancel()}>{t('ask.cancel')}</button>
      </div>
    </div>
  )
}

function LayerTools({ layer, onChange, onDownload }: { layer: OpeningLayer; onChange: (l: OpeningLayer) => void; onDownload: () => void }) {
  return (
    <div className="cr-op-layerbar" onPointerDown={(e) => e.stopPropagation()}>
      <button title={t('op.rotate')} onClick={() => onChange({ ...layer, rotation: (layer.rotation + 90) % 360 })}><IconRotate /></button>
      <button title={t('op.flipH')} onClick={() => onChange({ ...layer, flipX: !layer.flipX })}><IconFlipH /></button>
      <button title={t('op.flipV')} onClick={() => onChange({ ...layer, flipY: !layer.flipY })}><IconFlipV /></button>
      <i className="cr-op-sep" />
      <button title={t('op.toolDownload')} onClick={onDownload}><IconDownload size={18} /></button>
    </div>
  )
}

function Scene({ v, nodeId }: { v: OpeningVersion; nodeId: string }) {
  const layers = v.scene!.layers
  const root = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const bottom = bottomOf(layers)
  const save = (next: OpeningLayer[]) => updateVersion(nodeId, v.id, { scene: { layers: next, dirty: true } })
  const patch = (l: OpeningLayer) => save(layers.map((x) => (x.id === l.id ? l : x)))
  const current = layers.find((l) => l.id === selected && l.id !== bottom)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!current || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const r = root.current!.getBoundingClientRect()
      const nudge: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
      if (nudge[e.key]) {
        e.preventDefault()
        patch({ ...current, dx: current.dx + nudge[e.key][0] / r.width, dy: current.dy + nudge[e.key][1] / r.height })
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && layers.length > 1) {
        e.preventDefault()
        save(layers.filter((l) => l.id !== current.id))
        setSelected(null)
      } else if (e.code === 'BracketRight' || e.code === 'BracketLeft') {
        e.preventDefault()
        save(reorder(layers, current.id, e.code === 'BracketRight' ? (e.shiftKey ? 'top' : 'up') : e.shiftKey ? 'bottom' : 'down'))
      } else if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        setSelected(null)
      }
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  })
  const start = (e: ReactPointerEvent, kind: Drag['kind'], l: OpeningLayer) => {
    if (l.id === bottom) return setSelected(null)
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    setSelected(l.id)
    const r = root.current!.getBoundingClientRect()
    drag.current = { kind, id: l.id, x: e.clientX, y: e.clientY, start: l, cx: r.left + ((l.box[0] + l.box[2]) / 2 + l.dx) * r.width, cy: r.top + ((l.box[1] + l.box[3]) / 2 + l.dy) * r.height }
  }
  const move = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    const r = root.current!.getBoundingClientRect()
    if (d.kind === 'move') return patch({ ...d.start, dx: d.start.dx + (e.clientX - d.x) / r.width, dy: d.start.dy + (e.clientY - d.y) / r.height })
    const k = Math.hypot(e.clientX - d.cx, e.clientY - d.cy) / Math.max(1, Math.hypot(d.x - d.cx, d.y - d.cy))
    patch({ ...d.start, scale: Math.max(0.05, d.start.scale * k) })
  }
  const end = () => { drag.current = null }
  const pull = async (l: OpeningLayer) => {
    const url = await mergeOpeningLayers(l.url, [{ ...l, dx: 0, dy: 0, scale: 1, rotation: 0, flipX: false, flipY: false }])
    await downloadOpening(url, 'image')
  }
  return (
    <div ref={root} className="cr-op-scene" onPointerDown={() => setSelected(null)} onPointerMove={move} onPointerUp={end}>
      {[...layers].sort((a, b) => a.z - b.z).map((l) => {
        const [x0, y0, x1, y1] = l.box
        const [w, h] = [x1 - x0, y1 - y0]
        const style = {
          left: `${(x0 + l.dx) * 100}%`,
          top: `${(y0 + l.dy) * 100}%`,
          width: `${w * 100}%`,
          height: `${h * 100}%`,
          transform: `rotate(${l.rotation}deg) scale(${l.scale * (l.flipX ? -1 : 1)}, ${l.scale * (l.flipY ? -1 : 1)})`,
        }
        const on = l.id === current?.id
        return (
          <div
            key={l.id}
            className={`cr-op-layer${l.id === bottom ? ' is-locked' : ''}`}
            style={style}
            onPointerDown={(e) => start(e, 'move', l)}
            onContextMenu={(e) => { if (l.id === bottom) return; e.preventDefault(); setSelected(l.id); setMenu(e.currentTarget) }}
          >
            <img src={l.url} alt="" draggable={false} style={{ width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-x0 / w) * 100}%`, top: `${(-y0 / h) * 100}%` }} />
            {on && ['nw', 'ne', 'sw', 'se'].map((c) => <span key={c} className={`cr-op-handle is-${c}`} onPointerDown={(e) => start(e, 'size', l)} />)}
          </div>
        )
      })}
      {current && (
        <div className="cr-op-layer-tools" style={{ left: `${((current.box[0] + current.box[2]) / 2 + current.dx) * 100}%`, top: `${(current.box[1] + current.dy) * 100}%` }}>
          <LayerTools layer={current} onChange={patch} onDownload={() => void pull(current)} />
        </div>
      )}
      <Popover anchor={menu} open={!!menu && !!current} onClose={() => setMenu(null)} placement="bottom" className="cr-op-menu">
        {(['up', 'down', 'top', 'bottom'] as Order[]).map((o) => (
          <button key={o} onClick={() => { setMenu(null); if (current) save(reorder(layers, current.id, o)) }}>
            {t(`op.layerMove.${o}`)}<kbd>{ORDER_KEYS[o]}</kbd>
          </button>
        ))}
      </Popover>
    </div>
  )
}

export function LayerOverlay() {
  const { nodeId, v } = useStaged()
  if (!v) return null
  if (v.split?.status === 'loading') return <Splitting v={v} nodeId={nodeId} />
  if (v.split?.status === 'failed') return <Failed v={v} nodeId={nodeId} />
  if (v.scene) return <Scene v={v} nodeId={nodeId} />
  return <Entry v={v} nodeId={nodeId} />
}

export function LayerBar() {
  const { nodeId, v } = useStaged()
  const [busy, setBusy] = useState(false)
  if (!v?.scene) return null
  const discard = async () => {
    if (await ask({ title: t('op.layerDiscardTitle'), message: t('op.layerDiscardMessage'), confirm: t('ask.ok') })) {
      updateVersion(nodeId, v.id, { scene: undefined })
      setTool('select')
    }
  }
  const merge = async () => {
    setBusy(true)
    try {
      const url = await mergeOpeningLayers(v.url, v.scene!.layers)
      updateVersion(nodeId, v.id, { scene: undefined })
      setTool('select')
      addVersion({ source: 'layer', kind: 'image', url, base: v.url, origin: v.origin })
      toast(t('op.layerMergeSuccess'))
    } catch (e) {
      toast(e instanceof Error ? e.message : t('op.layerMergeFailed'), true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="cr-op-bar">
      <p>{t('op.layerEditorHint')}</p>
      <div>
        <button onClick={() => void discard()}>{t('op.layerDiscard')}</button>
        <button className="cr-op-bar-go" disabled={busy || !v.scene.dirty} onClick={() => void merge()}>{busy ? <span className="cr-spinner cr-spinner-sm" /> : t('op.merge')}</button>
      </div>
    </div>
  )
}
