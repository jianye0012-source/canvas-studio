import { Background, BackgroundVariant, MiniMap, useReactFlow, useStoreApi, type FinalConnectionState, type Node, type XYPosition } from '@xyflow/react'
import { useCallback, useEffect, useRef, useState, type ComponentType, type DragEvent, type MouseEvent } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { startBot, useBot } from '../../agent/bot'
import { registerCommandBus } from '../../agent/botCommands'
import { connectSelection, copySelection, duplicate, groupSelection, pasteAt, selectAll, stamp, tidy, ungroupSelection } from '../commands'
import { openDirector } from '../../agent/modes'
import { startPrefs } from '../../agent/prefs'
import { Director3dHost } from '../../director3d/Host'
import { useDirector } from '../../director3d/store'
import { setFocusHandler } from '../focus'
import { canGenerate } from '../../generation/generate'
import { redo, startHistory, undo } from '../undo'
import { t } from '../../platform/i18n'
import { run } from '../../generation/jobs'
import { BASE, MIN_ZOOM } from '../layout'
import { setHandleMenu } from '../handleMenu'
import { defaultSettings } from '../../generation/settings'
import { useLibrary } from '../../library/library'
import type { Kind } from '../../generation/models'
import { Director3dNode } from '../../nodes/Director3dNode'
import { GroupNode } from '../../nodes/GroupNode'
import { MediaNode } from '../../nodes/MediaNode'
import { fillWith } from '../fill'
import { MemoNode } from '../../nodes/MemoNode'
import { ScriptNode } from '../../nodes/ScriptNode'
import { StyleNode } from '../../nodes/StyleNode'
import { TextNode } from '../../nodes/TextNode'
import { freeNear, GAP, gridSpots, sizeOfNew } from '../placement'
import { SUBJECT_MIME } from '../refDrag'
import { editData, isEdit, nodeById, useReel, type ReelNode } from '../store'
import { applyTemplate, PRESET_MIME, useTemplates } from '../../generation/templates'
import { useEdit } from '../../timeline/editStore'
import { Editor } from '../../timeline/Editor'
import { AddMenu, type AddChoice } from './AddMenu'
import { AgentPanel } from '../../agent/ui/AgentPanel'
import { ContextMenu, type ContextTarget } from './ContextMenu'
import { mergeSelected } from './MenuExtras'
import { pickFiles, uploadAll, type Picked } from '../../ui/files'
import { FlowEdge } from './FlowEdge'
import { admitLink } from '../../generation/refs'
import { GpuNotice } from '../../three/GpuGate'
import { IconScissors, IconTap, KIND_ICONS } from '../../ui/icons'
import { insertSubject } from '../../library/ui/LibraryPanels'
import { Flow, SelectionOverlays } from './Flow'
import { confirmKeyDelete } from './nodeActions'
import { closeEditor } from '../../opening/store'
import { OpeningHost } from '../../opening/ui/Editor'
import { PanoramaHost } from '../../tools/image/ui/PanoramaHost'
import { ShortcutsDialog } from './ShortcutsDialog'
import { StarterCards } from './StarterCards'
import { isDocument, placeDocuments } from '../../nodes/textDocs'
import { SidePanels } from './SidePanels'
import { Storyboard } from '../../storyboard/ui/Storyboard'
import { CanvasControls, Toolbar } from './Toolbar'
import { useTool } from '../../tools/mode'
import { confirmRegenerate } from '../../script/ui/confirm'
import { attempt, Toast, toast } from '../../ui/Toast'
import { ErrorBoundary } from '../../ui/ErrorBoundary'
import { TopBar } from './TopBar'
import { useUi } from './uiState'

const guarded = <P extends object>(Card: ComponentType<P>) => (props: P) => <ErrorBoundary kind="card"><Card {...props} /></ErrorBoundary>

const media = guarded(MediaNode)

const nodeTypes = {
  text: guarded(TextNode),
  image: media,
  video: media,
  audio: media,
  group: guarded(GroupNode),
  script: guarded(ScriptNode),
  director3d: guarded(Director3dNode),
  memo: guarded(MemoNode),
  style: guarded(StyleNode),
}
const edgeTypes = { default: FlowEdge }

const QUICK: AddChoice[] = ['image', 'video', 'audio', 'script', 'edit']

interface Menu { at: { x: number; y: number }; anchor: 'above' | 'point'; flow: XYPosition; from?: { id: string; source: boolean } }

const typing = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable
}

const CONTROLS = 'button, a[href], select, [role="button"], [role="tab"], [role="radio"], [role="slider"], [role="spinbutton"], [role="dialog"]'

const onControl = (e: KeyboardEvent) => !!(e.target as HTMLElement).closest?.(CONTROLS)

export function Canvas() {
  const { onConnect, setViewport, addNode, link } = useReel(useShallow((s) => ({
    onConnect: s.onConnect,
    setViewport: s.setViewport,
    addNode: s.addNode,
    link: s.link,
  })))
  const empty = useReel((s) => s.nodes.length === 0)
  const [viewport] = useState(() => useReel.getState().viewport)
  const { minimap, snap, view, setPanel, setShortcuts } = useUi(useShallow((s) => ({ minimap: s.minimap, snap: s.snap, view: s.view, setPanel: s.setPanel, setShortcuts: s.setShortcuts })))
  const rf = useReactFlow()
  const flowStore = useStoreApi()
  const dropped = useRef(false)
  const [menu, setMenu] = useState<Menu | null>(null)
  const [context, setContext] = useState<ContextTarget | null>(null)
  const [hand, setHand] = useState(false)
  const [space, setSpace] = useState(false)
  const pointer = useRef({ x: innerWidth / 2, y: innerHeight / 2 })
  const editing = useEdit((s) => s.nodeId)

  useEffect(() => startHistory(), [])

  useEffect(() => {
    setFocusHandler((ids) => {
      const { nodes: all, edges: links, setGraph } = useReel.getState()
      setGraph(all.map((n) => ({ ...n, selected: ids.includes(n.id) })), links)
      setTimeout(() => void rf.fitView({ nodes: ids.map((id) => ({ id })), duration: 300, padding: 0.3, maxZoom: 1 }), 50)
    })
    const stopBot = startBot(useReel.getState().id)
    const stopPrefs = startPrefs()
    const stopBus = registerCommandBus()
    return () => { stopBot(); stopPrefs(); stopBus() }
  }, [rf])

  const placeFiles = useCallback((list: Picked[], at: XYPosition) => {
    const spots = gridSpots(at, list.length)
    list.forEach(({ url, kind, name }, i) => addNode(kind, freeNear(spots[i], ...spots.cell), { outputs: [url], name }))
  }, [addNode])

  const flowAtPointer = useCallback(() => rf.screenToFlowPosition(pointer.current), [rf])

  const openMenuAtPointer = useCallback(() => {
    setMenu({ at: pointer.current, anchor: 'point', flow: flowAtPointer() })
  }, [flowAtPointer])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && flowStore.getState().connection.inProgress) {
        e.preventDefault()
        e.stopPropagation()
        dropped.current = true
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: pointer.current.x, clientY: pointer.current.y }))
        return
      }
      if (typing(e) || useEdit.getState().nodeId) return
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const handled = () => { e.preventDefault(); e.stopPropagation() }
      if ((key === ' ' || key === 'tab') && onControl(e)) return
      if (key === ' ' && !e.repeat) { setSpace(true); return handled() }
      if (mod && key === 'z') { handled(); return e.shiftKey ? redo() : undo() }
      if (mod && key === 'y') { handled(); return redo() }
      if (mod && e.altKey && key === 'g') { handled(); return mergeSelected() }
      if ((mod || e.altKey) && key === 'g') { handled(); return e.shiftKey ? ungroupSelection() : groupSelection() }
      if (mod && key === 'd') { handled(); return duplicate(flowAtPointer()) }
      if (mod && key === 'l') { handled(); const r = connectSelection(); return toast(t(`parity.connect.${r}`), r !== 'connected') }
      if (mod && key === 'c') return copySelection()
      if (mod && key === 'a') { handled(); return selectAll() }
      if (mod && key === 'f') {
        handled()
        return useUi.setState({ panel: 'assets', assetSearch: true })
      }
      if (mod && (key === '=' || key === '+')) { handled(); return void rf.zoomIn({ duration: 200 }) }
      if (mod && key === '-') { handled(); return void rf.zoomOut({ duration: 200 }) }
      if (mod && key === '0') { handled(); return void rf.fitView({ duration: 300, padding: 0.15 }) }
      if (mod && key === '1') { handled(); return void rf.zoomTo(1, { duration: 200 }) }
      if (mod && key === 'enter') {
        handled()
        for (const n of useReel.getState().nodes) if (n.selected && !n.data.job && canGenerate(n)) void confirmRegenerate(n).then((ok) => ok && run(n.id))
        return
      }
      if (e.altKey && e.shiftKey && key === 'f') { handled(); tidy(); return }
      if (mod || e.altKey) return
      if (key === 'tab') { handled(); return openMenuAtPointer() }
      if (key === 'v') return setHand(false)
      if (key === 'h') return setHand(true)
      if (key === '?') return setShortcuts(true)
    }
    const up = (e: KeyboardEvent) => { if (e.key === ' ') setSpace(false) }
    const paste = (e: ClipboardEvent) => {
      if (typing(e as unknown as KeyboardEvent) || useEdit.getState().nodeId) return
      const files = [...(e.clipboardData?.files ?? [])]
      e.preventDefault()
      if (files.length) attempt(uploadAll(files).then((list) => placeFiles(list, flowAtPointer())))
      else pasteAt(flowAtPointer())
    }
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    document.addEventListener('paste', paste)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
      document.removeEventListener('paste', paste)
    }
  }, [rf, flowStore, openMenuAtPointer, flowAtPointer, placeFiles, setShortcuts])

  const create = (choice: AddChoice, m: Menu) => {
    setMenu(null)
    const kind = (['upload', 'history', 'library', 'director', 'breakdown'] as AddChoice[]).includes(choice) ? null : choice === 'edit' ? 'video' : choice as Kind
    const [w, h] = kind ? sizeOfNew({ type: kind, data: { settings: defaultSettings(kind), outputs: [], ...(choice === 'edit' ? editData() : {}) } } as never) : [BASE, BASE]
    // a node added from a + handle sits on that side of the drop point, then moves to the nearest free spot
    const x = m.from ? (m.from.source ? m.flow.x : m.flow.x - w) : m.flow.x - w / 2
    const at = freeNear({ x, y: m.flow.y - h / 2 }, w, h)
    if (choice === 'history') useUi.setState({ historyFrom: m.from ? { id: m.from.id, source: !!m.from.source, at } : null })
    if (choice === 'history' || choice === 'library') return setPanel(choice)
    if (choice === 'director') return useBot.setState({ open: true })
    if (choice === 'upload') return void pickFiles('image/*,video/*,audio/*', true).then((list) => placeFiles(list, at))
    if (choice === 'breakdown') return void pickFiles('video/*', false).then(([v]) => v && useTool.getState().open(addNode('video', at, { outputs: [v.url], name: v.name }), 'breakdown'))
    const id = choice === 'edit' ? addNode('video', at, editData()) : addNode(choice, at)
    if (m.from) m.from.source ? link(m.from.id, id) : link(id, m.from.id)
  }

  const centerMenu = (at: { x: number; y: number }) => {
    setMenu({ at, anchor: 'above', flow: rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 }) })
  }

  const quickAdd = (choice: AddChoice) => {
    if (choice === 'script') return openDirector('original')
    const flow = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
    create(choice, { at: pointer.current, anchor: 'point', flow })
  }

  useEffect(() => {
    const url = new URL(location.href)
    const [start, model] = (url.searchParams.get('start') ?? '').split(':')
    if (!start) return
    url.searchParams.delete('start')
    history.replaceState(null, '', url)
    if (useReel.getState().nodes.length) return
    if (start === 'director') return useBot.setState({ open: true })
    if (start === 'characters') return setPanel('library')
    if (!QUICK.includes(start as AddChoice)) return
    quickAdd(start as AddChoice)
    const added = useReel.getState().nodes.find((n) => n.selected)
    if (model && added) useReel.getState().patch(added.id, { model })
  }, [])

  const onDoubleClick = (e: MouseEvent) => {
    if (editing || !(e.target as HTMLElement).classList.contains('react-flow__pane')) return
    setMenu({ at: { x: e.clientX, y: e.clientY }, anchor: 'point', flow: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })
  }

  useEffect(() => setHandleMenu((id, source, at) => {
    const n = rf.getInternalNode(id)
    if (!n) return
    const { x, y } = n.internals.positionAbsolute
    const [w, h] = [n.measured.width ?? BASE, n.measured.height ?? BASE]
    setMenu({ at, anchor: 'point', flow: { x: source ? x + w + GAP : x - GAP, y: y + h / 2 }, from: { id, source } })
  }), [rf])

  const onConnectEnd = useCallback((e: globalThis.MouseEvent | TouchEvent, state: FinalConnectionState) => {
    if (dropped.current) {
      dropped.current = false
      return
    }
    if (state.isValid || !state.fromNode) return
    const p = 'changedTouches' in e ? e.changedTouches[0] : e
    setMenu({
      at: { x: p.clientX, y: p.clientY },
      anchor: 'point',
      flow: rf.screenToFlowPosition({ x: p.clientX, y: p.clientY }),
      from: { id: state.fromNode.id, source: state.fromHandle?.type === 'source' },
    })
  }, [rf])

  const emptyMediaAt = (at: XYPosition) => rf.getIntersectingNodes({ x: at.x, y: at.y, width: 1, height: 1 })
    .map((n) => nodeById(n.id))
    .find((n): n is ReelNode => !!n && (n.type === 'image' || n.type === 'video' || n.type === 'audio') && !n.data.outputs.length && !n.data.job && !n.data.op && !isEdit(n))

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    const at = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const preset = useTemplates.getState().list.find((tpl) => tpl.id === e.dataTransfer.getData(PRESET_MIME))
    if (preset) return void applyTemplate(preset, at)
    const subject = useLibrary.getState().subjects.find((s) => s.id === e.dataTransfer.getData(SUBJECT_MIME))
    if (subject) {
      insertSubject(subject, at)
      return
    }
    const files = [...e.dataTransfer.files]
    if (files.some(isDocument)) attempt(placeDocuments(files, at))
    // one file dropped on an empty picture, video or audio node of its kind fills that node
    const target = emptyMediaAt(at)
    attempt(uploadAll(files.filter((f) => !isDocument(f))).then((list) => {
      if (target && list.length === 1 && list[0].kind === target.type) return fillWith(target.id, list[0])
      placeFiles(list, at)
    }))
  }

  const onNodeDragStart = (e: globalThis.MouseEvent | TouchEvent, node: Node) => {
    if (!e.altKey) return
    if (!node.selected) useReel.getState().setGraph(useReel.getState().nodes.map((n) => ({ ...n, selected: n.id === node.id })), useReel.getState().edges)
    stamp(e.ctrlKey || e.metaKey)
  }

  const onNodeContextMenu = (e: MouseEvent, node: Node) => {
    e.preventDefault()
    if (editing) return
    if (!node.selected) useReel.getState().setGraph(useReel.getState().nodes.map((n) => ({ ...n, selected: n.id === node.id })), useReel.getState().edges)
    setContext({ at: { x: e.clientX, y: e.clientY }, node: node as ReelNode })
  }

  const onPaneContextMenu = (e: MouseEvent | globalThis.MouseEvent) => {
    e.preventDefault()
    if (editing) return
    setContext({ at: { x: e.clientX, y: e.clientY }, flow: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })
  }

  const panning = hand || space

  return (
    <div
      className={`cr-canvas${panning ? ' is-hand' : ''}`}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      onMouseMove={(e) => { pointer.current = { x: e.clientX, y: e.clientY } }}
    >
      <Flow
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onBeforeDelete={({ nodes }) => confirmKeyDelete(nodes)}
        onConnect={(c) => { if (!dropped.current && admitLink(c.source, c.target)) onConnect(c) }}
        onConnectEnd={onConnectEnd}
        onNodeDragStart={onNodeDragStart}
        onNodeContextMenu={onNodeContextMenu}
        onPaneContextMenu={onPaneContextMenu}
        onEdgeContextMenu={(e, edge) => { e.preventDefault(); if (!editing) setContext({ at: { x: e.clientX, y: e.clientY }, edge }) }}
        defaultViewport={viewport}
        onMoveEnd={(_, v) => setViewport(v)}
        zoomOnDoubleClick={false}
        nodesDraggable={!editing}
        nodesConnectable={!editing}
        elementsSelectable={!editing}
        panOnScroll={!editing}
        zoomOnScroll={!editing}
        zoomOnPinch={!editing}
        panOnScrollSpeed={1}
        selectionOnDrag={!panning && !editing}
        panOnDrag={editing ? false : panning ? true : [1]}
        snapToGrid={snap}
        snapGrid={[12, 12]}
        minZoom={MIN_ZOOM}
        maxZoom={8}
        deleteKeyCode={editing ? null : ['Backspace', 'Delete']}
        multiSelectionKeyCode={['Shift', 'Meta', 'Control']}
        disableKeyboardA11y
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={16} size={1} color="#474747" />
        {minimap && (
          <MiniMap
            className="cr-minimap"
            style={{ width: 150, height: 110 }}
            pannable
            zoomable
            nodeColor="#525252"
            nodeBorderRadius={2}
            maskColor="rgba(255, 255, 255, 0.04)"
            maskStrokeColor="rgba(255, 255, 255, 0.35)"
            maskStrokeWidth={1}
            bgColor="transparent"
          />
        )}
        <SelectionOverlays editing={editing} />
      </Flow>
      {empty && (
        <div className="cr-empty-canvas">
          <div className="cr-empty-hint"><IconTap />{t('canvas.doubleClickHint')}</div>
          <div className="cr-quick">
            {QUICK.map((k) => {
              const Icon = k === 'edit' ? IconScissors : KIND_ICONS[k as Kind]
              return <button key={k} onClick={() => quickAdd(k)}><span><Icon size={20} /></span>{t(`canvasQuick.${k}`)}</button>
            })}
          </div>
          <StarterCards />
        </div>
      )}
      {view === 'storyboard' && <Storyboard />}
      <TopBar />
      <SidePanels />
      {view === 'canvas' && <Toolbar hand={hand} setHand={setHand} onAdd={(x, y) => centerMenu({ x, y })} onCloseMenu={() => setMenu(null)} menuOpen={menu?.anchor === 'above'} />}
      {view === 'canvas' && <CanvasControls />}
      <ShortcutsDialog />
      <Toast />
      <PanoramaHost />
      <ErrorBoundary kind="overlay" onClose={() => useDirector.getState().close()}><Director3dHost /></ErrorBoundary>
      <ErrorBoundary kind="overlay" onClose={closeEditor}><OpeningHost /></ErrorBoundary>
      <GpuNotice />
      <AgentPanel />
      <ErrorBoundary kind="overlay" onClose={() => useEdit.getState().close()}><Editor /></ErrorBoundary>
      {menu && <AddMenu at={menu.at} anchor={menu.anchor} onPick={(c) => create(c, menu)} onClose={() => setMenu(null)} />}
      {context && <ContextMenu target={context} onClose={() => setContext(null)} onAdd={(at, flow) => setMenu({ at, anchor: 'point', flow })} />}
    </div>
  )
}
