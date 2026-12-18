import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import * as THREE from 'three'

import { t } from '../platform/i18n'
import { connectedPanorama } from './canvas'
import { applyTransform } from './edit'
import { DirectorEngine, type TransformMode } from './engine'
import { showView } from './editorView'
import { IconMove, IconScale, IconSelect } from './icons'
import { shownView, useLookThrough, watchPreview } from './playback'
import { assets } from './rig'
import type { Composition } from './model'
import { AgentComposer } from './AgentComposer'
import { FrameGuide } from './FrameGuide'
import { expandGroups, pickSelection } from './selection'
import { captureShot } from './shots'
import { switchView, useDirector } from './store'
import { IconTimeline } from './timelineIcons'
import { useTimeline } from './timelineState'
import { useReel } from '../canvas/store'
import { IconChevronRight, IconRotate, IconShot } from '../ui/icons'
import { Popover } from '../ui/Popover'

export const pointer = { x: 0, y: 0, inside: false }

function withPanorama(c: Composition, nodeId: string): Composition {
  if (c.environment.panoramaUrl) return c
  const pano = connectedPanorama(nodeId)
  return pano ? { ...c, environment: { ...c.environment, panoramaUrl: pano.url } } : c
}

function OrientationBall({ engine }: { engine: DirectorEngine }) {
  const [, tick] = useState(0)
  useEffect(() => {
    const turn = () => tick((n) => n + 1)
    engine.onTurn.add(turn)
    return () => { engine.onTurn.delete(turn) }
  }, [engine])
  const inv = engine.editorCamera.quaternion.clone().invert()
  const axes = [['x', '#f87171', 1, 0, 0], ['y', '#4ade80', 0, 1, 0], ['z', '#60a5fa', 0, 0, 1]] as const
  const points = axes.flatMap(([k, color, x, y, z]) => [1, -1].map((s) => {
    const v = new THREE.Vector3(x * s, y * s, z * s).applyQuaternion(inv)
    return { k: `${k}${s}`, color, s, x: 32 + v.x * 22, y: 32 - v.y * 22, z: v.z }
  })).sort((a, b) => a.z - b.z)
  return (
    <button className="d3-orient" title={t('d3.resetView')} onClick={() => { useDirector.setState({ view: 'director' }); showView(engine, 'default', true) }}>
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

const TOOL_ICONS: Record<TransformMode, ReactNode> = { translate: <IconSelect />, rotate: <IconRotate size={20} />, scale: <IconScale size={20} /> }

function Toolbar() {
  const { mode, view, composition, uploading: busy } = useDirector()
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const timeline = useTimeline((s) => s.open)
  const shoot = () => captureShot(view === 'camera' ? useDirector.getState().activeCamera : null)
  return (
    <div className="d3-toolbar">
      <button ref={setAnchor} className={`d3-tool${open ? ' is-on' : ''}`} title={t(`d3.mode.${mode}`)} onClick={() => setOpen(!open)}>{TOOL_ICONS[mode]}</button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="top" className="d3-menu">
        {MODES.map((m) => (
          <button key={m.id} className={`cr-menu-item${mode === m.id ? ' is-on' : ''}`} onClick={() => { useDirector.getState().setMode(m.id); setOpen(false) }}>
            {m.icon()}<span>{t(`d3.mode.${m.id}`)}</span><kbd>{m.key}</kbd>
          </button>
        ))}
      </Popover>
      <button className="d3-tool" disabled={busy || !composition?.cameras.length} title={t('d3.screenshot')} onClick={() => void shoot()}>
        {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconShot size={20} />}
      </button>
      <button className={`d3-tool${timeline ? ' is-on' : ''}`} title={t('d3t.timeline')} onClick={() => useTimeline.getState().set({ open: !timeline, picked: null })}><IconTimeline /></button>
    </div>
  )
}

function Bottom() {
  const [expanded, setExpanded] = useState(false)
  return (
    <div className="d3-bottom">
      {expanded
        ? <button className="d3-tools-folded" title={t('d3t.collapseComposer')} aria-label={t('d3t.collapseComposer')} onClick={() => setExpanded(false)}><IconChevronRight size={16} /></button>
        : <Toolbar />}
      <AgentComposer expanded={expanded} onExpand={() => setExpanded(true)} />
    </div>
  )
}

export function Viewport() {
  const host = useRef<HTMLDivElement>(null)
  const engine = useDirector((s) => s.engine)
  const { view, toast, toastAction, rendering, composition } = useDirector()
  const [missing, setMissing] = useState(false)

  useLayoutEffect(() => {
    const e = new DirectorEngine(host.current!, {
      pick: (id, additive) => {
        const { selected, select, composition: c } = useDirector.getState()
        if (c) select(pickSelection(c, selected, id, additive))
      },
      pickMember: (id) => useDirector.getState().select([id]),
      transform: applyTransform,
      view: () => setMissing(assets.missing),
      modelFailed: () => useDirector.getState().notify(t('d3.modelFailed')),
    })
    useDirector.setState({ engine: e })
    const sync = (s = useDirector.getState()) => {
      if (!s.composition || !s.nodeId) return
      e.setAspect(s.composition.aspectRatio)
      e.applyComposition(withPanorama(s.composition, s.nodeId))
      e.setSelection(expandGroups(s.composition, s.selected))
      const character = s.selected.length === 1 && s.composition.characters.some((c) => c.id === s.selected[0])
      e.showJoints(character && s.tab === 'pose' ? s.selected[0] : null)
      e.setTransformMode(s.mode)
      e.setLabels(s.labels)
      e.setSnap(s.snap)
      e.setView(shownView(s))
    }
    sync()
    const stop = useDirector.subscribe((s, prev) => {
      const changed = s.composition !== prev.composition || s.selected !== prev.selected || s.tab !== prev.tab || s.mode !== prev.mode
        || s.labels !== prev.labels || s.snap !== prev.snap || s.view !== prev.view || s.activeCamera !== prev.activeCamera
      if (changed) sync(s)
    })
    const stopReel = useReel.subscribe((s, prev) => { if (s.edges !== prev.edges || s.nodes !== prev.nodes) sync() })
    const stopLook = useLookThrough.subscribe(() => e.setView(shownView()))
    const stopPreview = watchPreview()
    return () => {
      stop()
      stopReel()
      stopLook()
      stopPreview()
      e.dispose()
    }
  }, [])

  const cameras = composition?.cameras ?? []
  return (
    <div className="d3-viewport" onPointerMove={(e) => Object.assign(pointer, { x: e.clientX, y: e.clientY, inside: true })} onPointerLeave={() => { pointer.inside = false }}>
      <div ref={host} className="d3-canvas-host" />
      <FrameGuide />
      <div className="d3-viewswitch">
        <button className={view === 'director' ? 'is-on' : ''} onClick={() => switchView('director')}>{t('d3.directorView')}</button>
        <button className={view === 'camera' ? 'is-on' : ''} disabled={!cameras.length} onClick={() => switchView('camera')}>{t('d3.cameraView')}</button>
      </div>
      {engine && <OrientationBall engine={engine} />}
      {missing && <div className="d3-missing">{t('d3.assetsMissing')}</div>}
      <Bottom />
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
