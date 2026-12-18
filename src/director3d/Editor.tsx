import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import { nodeById } from '../canvas/store'
import { IconAspect, IconClose, IconLayers, IconPanel } from '../ui/icons'
import { attempt } from '../ui/Toast'
import { coverShot, saveComposition, saveCover } from './canvas'
import { copySelection, deleteSelection, groupSelection, paste, ungroupSelection, viewToCamera } from './edit'
import { showView } from './editorView'
import { Help } from './HelpMenu'
import { ImportButton } from './import/ImportButton'
import { IconCameraNav, IconCharacterNav, IconCodeNav, IconPanoramaNav } from './icons'
import { AddCameraPanel, AddCharacterPanel } from './panels/AddPanels'
import { deletePicked, escapePicked } from './picked'
import { CodePanel, usePluginRuntime } from './panels/CodePanel'
import { AspectPanel, PanoramaPanel } from './panels/OtherPanels'
import { Properties } from './panels/Properties'
import { ScenePanel } from './panels/ScenePanel'
import { useDirector, type NavPanel } from './store'
import { TimelineDock } from './TimelineDock'
import { useTimeline } from './timelineState'
import { Player, togglePlay } from './Player'
import { pointer, Viewport } from './Viewport'
import { walkDir, walkDown, walkUp } from './walk'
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

const SAVE_MS = 400

const PLAIN_INPUTS = ['range', 'color', 'checkbox', 'radio', 'button', 'file']

const typing = (el: EventTarget) => {
  const e = el as HTMLElement
  return (e.tagName === 'INPUT' && !PLAIN_INPUTS.includes((e as HTMLInputElement).type)) || e.tagName === 'TEXTAREA' || e.isContentEditable
}

export function onKey(e: KeyboardEvent) {
  e.stopPropagation()
  const s = useDirector.getState()
  const engine = s.engine
  const key = e.key.toLowerCase()
  if (typing(e.target)) {
    // a box that lets go of the focus on Enter or Esc hands it to the editor, so Ctrl Z right after it undoes
    if (document.activeElement === document.body) (e.currentTarget as HTMLElement).focus()
    return
  }
  if (!engine) return
  const mod = e.ctrlKey || e.metaKey
  const handled = () => e.preventDefault()
  const walk = walkDir(e)
  if (walk) { handled(); return walkDown(walk, e) }
  if (mod && key === 'z') { handled(); return e.shiftKey ? s.redo() : s.undo() }
  if (mod && key === 'g') { handled(); return e.shiftKey ? ungroupSelection() : groupSelection() }
  if (mod && e.shiftKey && key === 'd') { handled(); return ungroupSelection() }
  if (mod && key === 'c') return copySelection()
  if (mod && key === 'v') { handled(); return paste(pointer.inside ? engine.pointer.groundPoint(pointer.x, pointer.y) : null) }
  if (mod || e.altKey) return
  if (e.code === 'Space') { handled(); return e.repeat ? undefined : togglePlay() }
  if (key === 'delete' || key === 'backspace') { handled(); return deletePicked() || deleteSelection() }
  if (key === 'escape') return escapePicked() || s.select([])
  if (key === 'v') return s.setMode('translate')
  if (key === 'r') return s.setMode('rotate')
  if (key === 'f') return s.setMode('scale')
  if (key === 'x') return useDirector.setState({ snap: !s.snap })
  if (key === 'c') {
    const cam = s.view === 'director' && s.composition?.cameras.find((c) => s.selected.includes(c.id))
    return cam ? viewToCamera(cam.id) : undefined
  }
  if (key === 't') return showView(engine, 'top')
  if (key === 'y') return showView(engine, 'front')
  if (key === 'h') {
    useDirector.setState({ view: 'director' })
    return showView(engine, 'default')
  }
  if ('wasdqe'.includes(key) && key.length === 1) {
    engine.fast = e.shiftKey
    engine.keys.add(key)
  }
}

function onKeyUp(e: KeyboardEvent) {
  if (e.code === 'Space' && !typing(e.target)) e.preventDefault()
  walkUp(walkDir({ key: e.key, code: e.code, ctrlKey: false, metaKey: false }))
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

  // a focused control that goes away with its object leaves the focus on the page, where the shortcuts would stop working
  useEffect(() => {
    if (document.activeElement === document.body) root.current?.focus()
  })

  const closing = useRef(false)
  // the cover is rendered before the editor goes, as closing it takes the scene down with it
  const close = async () => {
    const { engine, composition, nodeId: id, uploading, notify } = useDirector.getState()
    if (uploading) return notify(t('d3.shotUploading'))
    if (closing.current) return
    closing.current = true
    if (engine && composition && id) {
      saveComposition(id, composition)
      const shot = coverShot(engine, id, composition, { ...engine.viewCamera(), fov: engine.editorCamera.fov })
      if (shot) {
        attempt(shot.then((blob) => saveCover(id, composition, blob)))
        await shot.catch(() => undefined)
      }
    }
    onClose()
  }

  const name = nodeId ? nodeById(nodeId)?.data.name : ''
  return createPortal(
    <div ref={root} className="d3-editor" tabIndex={-1} onKeyDown={onKey} onKeyUp={onKeyUp} onPaste={(e) => e.stopPropagation()}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) walkUp(null) }}>
      <div className="d3-main">
        <aside className={`d3-left${navOpen ? '' : ' is-collapsed'}`}>
          <header className="d3-left-head">
            <button className="d3-icon-btn" title={t('d3.close')} onClick={() => void close()}><IconClose size={18} /></button>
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
      <Player />
    </div>,
    document.body,
  )
}
