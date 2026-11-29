import { useEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'

import { t } from '../platform/i18n'
import { connectedPanorama } from './canvas'
import { applyTransform, captureShot, moveCamera } from './edit'
import { DirectorEngine, type TransformMode } from './engine'
import { IconMove, IconScale, IconSelect } from './icons'
import { assets } from './rig'
import type { Composition } from './model'
import { AgentComposer } from './AgentComposer'
import { useDirector } from './store'
import { IconTimeline } from './timelineIcons'
import { useTimeline } from './timelineState'
import { useReel } from '../canvas/store'
import { IconRotate, IconShot } from '../ui/icons'
import { Popover } from '../ui/Popover'

export const pointer = { x: 0, y: 0, inside: false }

function expand(c: Composition, ids: string[]): string[] {
  return [...new Set(ids.flatMap((id) => c.characterGroups.find((g) => g.id === id)?.members.map((m) => m.id) ?? [id]))]
}

function withPanorama(c: Composition, nodeId: string): Composition {
  if (c.environment.panoramaUrl) return c
  const pano = connectedPanorama(nodeId)
  return pano ? { ...c, environment: { ...c.environment, panoramaUrl: pano.url } } : c
}

function OrientationBall({ engine }: { engine: DirectorEngine }) {
  const [, tick] = useState(0)
  useEffect(() => {
    let frame = 0
    const loop = () => { tick((n) => n + 1); frame = window.setTimeout(loop, 100) }
    loop()
    return () => clearTimeout(frame)
  }, [])
  const inv = engine.editorCamera.quaternion.clone().invert()
  const axes = [['x', '#f87171', 1, 0, 0], ['y', '#4ade80', 0, 1, 0], ['z', '#60a5fa', 0, 0, 1]] as const
  const points = axes.flatMap(([k, color, x, y, z]) => [1, -1].map((s) => {
    const v = new THREE.Vector3(x * s, y * s, z * s).applyQuaternion(inv)
    return { k: `${k}${s}`, color, s, x: 32 + v.x * 22, y: 32 - v.y * 22, z: v.z }
  })).sort((a, b) => a.z - b.z)
  return (
    <button className="d3-orient" title={t('d3.resetView')} onClick={() => engine.presetView('reset')}>
      <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden>
        <circle cx="32" cy="32" r="31" fill="rgba(20, 24, 34, 0.85)" />
        {points.map((p) => (
          <g key={p.k}>
            {p.s > 0 && <line x1="32" y1="32" x2={p.x} y2={p.y} stroke={p.color} strokeWidth="2" />}
            <circle cx={p.x} cy={p.y} r={p.s > 0 ? 4.5 : 3.5} fill={p.s > 0 ? p.color : '#3a4152'} />
          </g>
        ))}
      </svg>
      <span>{t('d3.resetView')}</span>
    </button>
  )
}

const MODES: { id: TransformMode; icon: () => ReactNode; key: string }[] = [
  { id: 'translate', icon: () => <IconMove />, key: 'V' },
  { id: 'rotate', icon: () => <IconRotate />, key: 'R' },
  { id: 'scale', icon: () => <IconScale />, key: 'F' },
]

function Toolbar() {
  const { mode, view, composition } = useDirector()
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const timeline = useTimeline((s) => s.open)
  const shoot = async () => {
    setBusy(true)
    try {
      await captureShot(view === 'camera' ? useDirector.getState().activeCamera : null)
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="d3-toolbar">
      <button ref={setAnchor} className={`d3-tool${open ? ' is-on' : ''}`} title={t(`d3.mode.${mode}`)} onClick={() => setOpen(!open)}><IconSelect /></button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="top" className="d3-menu">
        {MODES.map((m) => (
          <button key={m.id} className={`cr-menu-item${mode === m.id ? ' is-on' : ''}`} onClick={() => { useDirector.setState({ mode: m.id }); setOpen(false) }}>
            {m.icon()}<span>{t(`d3.mode.${m.id}`)}</span><kbd>{m.key}</kbd>
          </button>
        ))}
      </Popover>
      <button className="d3-tool" disabled={busy || !composition?.cameras.length} title={t('d3.screenshot')} onClick={() => void shoot()}>
        {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconShot size={20} />}
      </button>
      <button className={`d3-tool${timeline ? ' is-on' : ''}`} title={t('d3t.timeline')} onClick={() => useTimeline.getState().set({ open: !timeline })}><IconTimeline /></button>
    </div>
  )
}

export function Viewport() {
  const host = useRef<HTMLDivElement>(null)
  const engine = useDirector((s) => s.engine)
  const { view, toast, toastAction, rendering, composition } = useDirector()
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    const e = new DirectorEngine(host.current!, {
      pick: (id, additive) => {
        const { selected, select, composition: c } = useDirector.getState()
        const group = id && c?.characterGroups.find((g) => g.members.some((m) => m.id === id) && selected.includes(g.id))
        const target = group ? group.id : id
        if (!target) return select(additive ? selected : [])
        select(additive ? (selected.includes(target) ? selected.filter((x) => x !== target) : [...selected, target]) : [target])
      },
      transform: applyTransform,
      cameraMove: moveCamera,
      view: () => setMissing(assets.missing),
    })
    useDirector.setState({ engine: e })
    const sync = (s = useDirector.getState()) => {
      if (!s.composition || !s.nodeId) return
      e.setAspect(s.composition.aspectRatio)
      e.applyComposition(withPanorama(s.composition, s.nodeId))
      e.setSelection(expand(s.composition, s.selected))
      const character = s.selected.length === 1 && s.composition.characters.some((c) => c.id === s.selected[0])
      e.showJoints(character && s.tab === 'pose' ? s.selected[0] : null)
      e.setTransformMode(s.mode)
      e.setLabels(s.labels)
      e.setSnap(s.snap)
      e.setView(s.view === 'camera' && s.activeCamera ? { kind: 'camera', id: s.activeCamera } : { kind: 'director' })
    }
    sync()
    const stop = useDirector.subscribe((s, prev) => {
      const changed = s.composition !== prev.composition || s.selected !== prev.selected || s.tab !== prev.tab || s.mode !== prev.mode
        || s.labels !== prev.labels || s.snap !== prev.snap || s.view !== prev.view || s.activeCamera !== prev.activeCamera
      if (changed) sync(s)
    })
    const stopReel = useReel.subscribe((s, prev) => { if (s.edges !== prev.edges || s.nodes !== prev.nodes) sync() })
    return () => {
      stop()
      stopReel()
      e.dispose()
    }
  }, [])

  const cameras = composition?.cameras ?? []
  const setView = (kind: 'director' | 'camera') => {
    const { selected, activeCamera } = useDirector.getState()
    const pick = cameras.find((c) => selected.includes(c.id))?.id ?? (cameras.some((c) => c.id === activeCamera) ? activeCamera : cameras[0]?.id)
    useDirector.setState({ view: kind, activeCamera: pick ?? null })
  }
  const active = cameras.find((c) => c.id === useDirector.getState().activeCamera)
  return (
    <div className="d3-viewport" onPointerMove={(e) => Object.assign(pointer, { x: e.clientX, y: e.clientY, inside: true })} onPointerLeave={() => { pointer.inside = false }}>
      <div ref={host} className="d3-canvas-host" />
      <div className="d3-viewswitch">
        <button className={view === 'director' ? 'is-on' : ''} onClick={() => setView('director')}>{t('d3.directorView')}</button>
        <button className={view === 'camera' ? 'is-on' : ''} disabled={!cameras.length} onClick={() => setView('camera')}>{t('d3.cameraView')}</button>
      </div>
      {view === 'camera' && active && <div className="d3-view-label">{active.label}</div>}
      {engine && <OrientationBall engine={engine} />}
      {missing && <div className="d3-missing">{t('d3.assetsMissing')}</div>}
      <div className="d3-bottom">
        <Toolbar />
        <AgentComposer />
      </div>
      {rendering !== null && <div className="d3-toast is-busy"><span className="cr-spinner cr-spinner-xs" />{t('d3g.rendering', Math.round(rendering * 100))}</div>}
      {rendering === null && toast && (
        <div className={`d3-toast${toastAction ? ' has-action' : ''}`}>
          {toast}
          {toastAction && <button onClick={toastAction.run}>{toastAction.label}</button>}
        </div>
      )}
    </div>
  )
}
