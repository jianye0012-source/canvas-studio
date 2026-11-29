import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import { nodeById } from '../canvas/store'
import { IconAspect, IconClose, IconHelp, IconLayers, IconPanel } from '../ui/icons'
import { Popover } from '../ui/Popover'
import { attempt } from '../ui/Toast'
import { saveComposition, updateCover } from './canvas'
import { copySelection, deleteSelection, groupSelection, paste, patchSelected, ungroupSelection, viewToCamera } from './edit'
import { ImportButton } from './import/ImportButton'
import { IconCameraNav, IconCharacterNav, IconCodeNav, IconPanoramaNav } from './icons'
import type { Character, Prop } from './model'
import { AddCameraPanel, AddCharacterPanel } from './panels/AddPanels'
import { CodePanel, usePluginRuntime } from './panels/CodePanel'
import { AspectPanel, PanoramaPanel } from './panels/OtherPanels'
import { Properties } from './panels/Properties'
import { ScenePanel } from './panels/ScenePanel'
import { selectedRefs, useDirector, type NavPanel } from './store'
import { TimelineDock } from './TimelineDock'
import { useTimeline } from './timelineState'
import { pointer, Viewport } from './Viewport'
import '../styles/director3d.css'

const NAV: { id: NavPanel; icon: ReactNode }[] = [
  { id: 'scene', icon: <IconLayers size={20} /> },
  { id: 'character', icon: <IconCharacterNav /> },
  { id: 'camera', icon: <IconCameraNav /> },
  { id: 'panorama', icon: <IconPanoramaNav /> },
  { id: 'aspect', icon: <IconAspect size={20} /> },
  { id: 'code', icon: <IconCodeNav /> },
]

const PANELS: Record<NavPanel, () => ReactNode> = {
  scene: () => <ScenePanel />,
  character: () => <AddCharacterPanel />,
  camera: () => <AddCameraPanel />,
  panorama: () => <PanoramaPanel />,
  aspect: () => <AspectPanel />,
  code: () => <CodePanel />,
}

const SHORTCUTS = ['move', 'rotate', 'scale', 'fly', 'nudge', 'views', 'snap', 'applyView', 'undo', 'redo', 'group', 'ungroup', 'copy', 'paste', 'delete', 'escape']
const KEYS: Record<string, string> = {
  move: 'V', rotate: 'R', scale: 'F', fly: 'W A S D Q E', nudge: '← → ↑ ↓', views: 'T / Y / H', snap: 'X', applyView: 'C', undo: 'Ctrl Z', redo: 'Ctrl Shift Z',
  group: 'Ctrl G', ungroup: 'Ctrl Shift G', copy: 'Ctrl C', paste: 'Ctrl V', delete: 'Delete', escape: 'Esc',
}
const GUIDE = [1, 2, 3, 4, 5, 6]
const NUDGE: Record<string, [number, number]> = { arrowleft: [-0.1, 0], arrowright: [0.1, 0], arrowup: [0, -0.1], arrowdown: [0, 0.1] }
const SAVE_MS = 400

function Help() {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState<'keys' | 'guide' | null>(null)
  const show = (s: 'keys' | 'guide') => { setSheet(s); setOpen(false) }
  return (
    <>
      <button ref={setAnchor} className="d3-nav-btn d3-help-btn" title={t('d3.help')} onClick={() => setOpen(!open)}><IconHelp size={20} /></button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="top" className="d3-menu">
        <button className="cr-menu-item" onClick={() => show('guide')}>{t('d3.guide')}</button>
        <button className="cr-menu-item" onClick={() => show('keys')}>{t('d3.shortcuts')}</button>
      </Popover>
      {sheet && createPortal(
        <div className="d3-sheet-mask" onClick={() => setSheet(null)}>
          <div className="d3-sheet" onClick={(e) => e.stopPropagation()}>
            <header><b>{t(sheet === 'keys' ? 'd3.shortcuts' : 'd3.guide')}</b><button onClick={() => setSheet(null)}><IconClose size={18} /></button></header>
            {sheet === 'keys'
              ? SHORTCUTS.map((k) => <div key={k} className="d3-sheet-row"><span>{t(`d3.key.${k}`)}</span><kbd>{KEYS[k]}</kbd></div>)
              : GUIDE.map((n) => <div key={n} className="d3-sheet-row d3-guide-row"><kbd>{n}</kbd><span>{t(`d3.guide.${n}`)}</span></div>)}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}

const typing = (el: EventTarget) => {
  const e = el as HTMLElement
  return e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.isContentEditable
}

function onKey(e: KeyboardEvent) {
  e.stopPropagation()
  const s = useDirector.getState()
  const engine = s.engine
  const key = e.key.toLowerCase()
  if (typing(e.target) || !engine) return
  const mod = e.ctrlKey || e.metaKey
  const handled = () => e.preventDefault()
  if (mod && key === 'z') { handled(); return e.shiftKey ? s.redo() : s.undo() }
  if (mod && key === 'y') { handled(); return s.redo() }
  if (mod && key === 'g') { handled(); return e.shiftKey ? ungroupSelection() : groupSelection() }
  if (mod && e.shiftKey && key === 'd') { handled(); return ungroupSelection() }
  if (mod && key === 'c') return copySelection()
  if (mod && key === 'v') { handled(); return paste(pointer.inside ? engine.groundPoint(pointer.x, pointer.y) : null) }
  if (mod || e.altKey) return
  if (key === 'delete' || key === 'backspace') { handled(); return deleteSelection() }
  if (key === 'escape') return s.select([])
  if (key === 'v') return useDirector.setState({ mode: 'translate' })
  if (key === 'r') return useDirector.setState({ mode: 'rotate' })
  if (key === 'f') return useDirector.setState({ mode: 'scale' })
  if (key === 'x') return useDirector.setState({ snap: !s.snap })
  if (key === 'c') {
    const cam = s.view === 'director' && s.composition?.cameras.find((c) => s.selected.includes(c.id))
    return cam ? viewToCamera(cam.id) : undefined
  }
  if (key === 't') return engine.presetView('top')
  if (key === 'y') return engine.presetView('front')
  if (key === 'h') return engine.presetView('reset')
  if ('wasdqe'.includes(key) && key.length === 1) {
    engine.fast = e.shiftKey
    engine.keys.add(key)
    return
  }
  const nudge = NUDGE[key]
  if (nudge && selectedRefs().length) {
    handled()
    const move = <T extends Character | Prop>(x: T) => ({ position: { x: x.position.x + nudge[0], y: x.position.y, z: x.position.z + nudge[1] } }) as Partial<T>
    patchSelected<Character>('character', move)
    patchSelected<Prop>('prop', move)
  }
}

function onKeyUp(e: KeyboardEvent) {
  const engine = useDirector.getState().engine
  engine?.keys.delete(e.key.toLowerCase())
  if (engine) engine.fast = e.shiftKey
}

export function Editor({ onClose }: { onClose: () => void }) {
  const root = useRef<HTMLDivElement>(null)
  const { nav, navOpen, nodeId } = useDirector()
  const timeline = useTimeline((s) => s.open)
  usePluginRuntime()

  useEffect(() => {
    root.current?.focus()
    let timer = 0
    const stop = useDirector.subscribe((s, prev) => {
      if (s.composition === prev.composition || s.dragging || !s.composition || !s.nodeId) return
      clearTimeout(timer)
      const { nodeId: id, composition } = s
      timer = window.setTimeout(() => saveComposition(id, composition), SAVE_MS)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])

  const close = () => {
    const { engine, composition, nodeId: id } = useDirector.getState()
    if (engine && composition && id) {
      saveComposition(id, composition)
      const main = composition.cameras[0]
      if (main) attempt(updateCover(id, composition, () => engine.renderImage(main.id, 640, 360)))
    }
    onClose()
  }

  const name = nodeId ? nodeById(nodeId)?.data.name : ''
  return createPortal(
    <div ref={root} className="d3-editor" tabIndex={-1} onKeyDown={onKey} onKeyUp={onKeyUp} onPaste={(e) => e.stopPropagation()}>
      <div className="d3-main">
        <aside className={`d3-left${navOpen ? '' : ' is-collapsed'}`}>
          <header className="d3-left-head">
            <button className="d3-icon-btn" title={t('d3.close')} onClick={close}><IconClose size={18} /></button>
            {navOpen && <b title={name}>{t('d3.title')}</b>}
            <button className="d3-icon-btn d3-collapse" title={t('d3.collapse')} onClick={() => useDirector.setState({ navOpen: !navOpen })}><IconPanel size={18} /></button>
          </header>
          <div className="d3-left-body">
            <nav className="d3-nav">
              {NAV.map((n, i) => (
                <div key={n.id} className={i === 0 ? 'd3-nav-first' : undefined}>
                  <button
                    className={`d3-nav-btn${nav === n.id && navOpen ? ' is-on' : ''}`}
                    title={t(`d3.nav.${n.id}`)}
                    onClick={() => useDirector.setState({ nav: n.id, navOpen: true })}
                  >
                    {n.icon}
                  </button>
                </div>
              ))}
              <ImportButton />
              <span className="d3-nav-fill" />
              <Help />
            </nav>
            {navOpen && (
              <section className="d3-panel">
                <div className="d3-panel-title">{t(`d3.nav.${nav}`)}</div>
                {PANELS[nav]()}
              </section>
            )}
          </div>
        </aside>
        <Viewport />
        <Properties />
      </div>
      {timeline && <TimelineDock />}
    </div>,
    document.body,
  )
}
