import { Background, BackgroundVariant, MiniMap, SelectionMode, useReactFlow, useStoreApi, type FinalConnectionState, type Node, type XYPosition } from '@xyflow/react'
import { useCallback, useEffect, useRef, useState, type ComponentType, type DragEvent, type MouseEvent } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { startBot, useBot } from '../../agent/bot'
import { registerCommandBus } from '../../agent/botCommands'
import { CLIP_MARK, connectSelection, copySelection, duplicate, groupNodes, groupSelection, pasteAt, selectAll, stamp, ungroupSelection } from '../commands'
import { fitMain, tidyCanvas } from '../tidy'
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
import { freeNear, GAP, sizeOfNew } from '../placement'
import { FOLDER_MIME, SUBJECT_MIME } from '../refDrag'
import { locationOf } from '../../library/assetFolders'
import { editData, isEdit, nodeById, useReel, type ReelNode } from '../store'
import { applyTemplate, PRESET_MIME, useTemplates } from '../../generation/templates'
import { useEdit } from '../../timeline/editStore'
import { Editor } from '../../timeline/Editor'
import { AddMenu, type AddChoice } from './AddMenu'
import { AgentPanel } from '../../agent/ui/AgentPanel'
import { ContextMenu, type ContextTarget } from './ContextMenu'
import { mergeSelected } from './MenuExtras'
import { chooseFiles, kindOfFile, pickFiles, uploadAll } from '../../ui/files'
import { FlowEdge, PendingLink } from './FlowEdge'
import { LinkFeedback } from './LinkFeedback'
import { admitLink, loops } from '../../generation/refs'
import { settleDrag } from '../groupOps'
import { pastesAsText, pasteText, placeFiles, placeUploads } from '../paste'
import { GpuNotice } from '../../three/GpuGate'
import { IconScissors, IconTap, KIND_ICONS } from '../../ui/icons'
import { insertSubject } from '../../library/ui/LibraryPanels'
import { Flow, SelectionOverlays } from './Flow'
import { focusNodes, glideTo, noneInView, zoomToCard } from './viewMoves'
import { confirmKeyDelete } from './nodeActions'
import { closeEditor } from '../../opening/store'
import { OpeningHost } from '../../opening/ui/Editor'
import { PanoramaHost } from '../../tools/image/ui/PanoramaHost'
import { SettingsDialog } from './SettingsDialog'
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
import { gestureKey, useGestures } from './useGestures'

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

interface Menu { at: { x: number; y: number }; anchor: 'above' | 'point'; flow: XYPosition; from?: { id: string; source: boolean }; dropped?: boolean }

const typing = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable
}

const CONTROLS = 'button, a[href], select, [role="button"], [role="tab"], [role="radio"], [role="slider"], [role="spinbutton"], [role="dialog"]'

const onControl = (e: KeyboardEvent) => !!(e.target as HTMLElement).closest?.(CONTROLS)

const LOOK_MS = 250
const NO_FOCUS = ['group', 'script', 'memo', 'text', 'director3d']
const FOCUS_IGNORE = 'a, button, input, select, textarea, [contenteditable="true"], [role="button"], .react-flow__node-toolbar, .cr-node-title, .cr-group-title'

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
  const [linking, setLinking] = useState(false)
  const [lost, setLost] = useState(false)
  const looking = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [space, setSpace] = useState(false)
  const pointer = useRef({ x: innerWidth / 2, y: innerHeight / 2 })
  const clicked = useRef<{ x: number; y: number } | null>(null)
  const over = useRef(false)
  const pastes = useRef(0)
  const root = useRef<HTMLDivElement>(null)
  const editing = useEdit((s) => s.nodeId)

  useEffect(() => startHistory(), [])

  useEffect(() => {
    setFocusHandler((ids) => {
      const { nodes: all, edges: links, setGraph } = useReel.getState()
      setGraph(all.map((n) => ({ ...n, selected: ids.includes(n.id) })), links)
      setTimeout(() => focusNodes(rf, ids), 50)
    })
    const stopBot = startBot(useReel.getState().id)
    const stopPrefs = startPrefs()
    const stopBus = registerCommandBus()
    return () => { stopBot(); stopPrefs(); stopBus() }
  }, [rf])

  const flowAtPointer = useCallback(() => rf.screenToFlowPosition(pointer.current), [rf])

  const openMenuAtClick = useCallback(() => {
    const at = clicked.current ?? { x: innerWidth / 2, y: innerHeight / 2 }
    setMenu({ at, anchor: 'point', flow: rf.screenToFlowPosition(at) })
  }, [rf])

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && flowStore.getState().connection.inProgress) {
        e.preventDefault()
        e.stopPropagation()
        dropped.current = true
        document.dispatchEvent(new MouseEvent('mouseup', { clientX: pointer.current.x, clientY: pointer.current.y }))
        return
      }
      const mod = e.ctrlKey || e.metaKey
      const key = e.key.toLowerCase()
      const handled = () => { e.preventDefault(); e.stopPropagation() }
      if (mod && key === 'd' && !e.shiftKey && !useEdit.getState().nodeId) { handled(); return duplicate(flowAtPointer()) }
      if (typing(e) || useEdit.getState().nodeId) return
      if (gestureKey(e, rf, flowAtPointer)) return handled()
      if ((key === ' ' || key === 'tab') && onControl(e)) return
      if (key === ' ' && !e.repeat) { setSpace(true); return handled() }
      if (mod && key === 'z') { handled(); return e.shiftKey ? redo() : undo() }
      if (mod && key === 'y') { handled(); return redo() }
      if (mod && e.altKey && key === 'g') { handled(); return mergeSelected() }
      if ((mod || e.altKey) && key === 'g') { handled(); return e.shiftKey ? ungroupSelection() : groupSelection() }
      if (mod && key === 'l') { handled(); const r = connectSelection(); return toast(t(`parity.connect.${r}`), r !== 'connected') }
      if (mod && key === 'a') { handled(); return selectAll() }
      if (mod && key === 'f') {
        handled()
        return useUi.setState({ panel: 'assets', assetSearch: true })
      }
      if (mod && (key === '=' || key === '+')) { handled(); return void rf.zoomIn({ duration: 200 }) }
      if (mod && key === '-') { handled(); return void rf.zoomOut({ duration: 200 }) }
      if (mod && key === '0') { handled(); return void rf.fitView({ duration: 300 }) }
      if (mod && key === 'enter') {
        handled()
        for (const n of useReel.getState().nodes) if (n.selected && !n.data.job && canGenerate(n)) void confirmRegenerate(n).then((ok) => ok && run(n.id))
        return
      }
      if (e.altKey && e.shiftKey && key === 'f') { handled(); return void tidyCanvas(rf.fitView).then((ok) => { if (!ok) toast(t('arrange.noChange')) }) }
      if (mod || e.altKey) return
      if (key === 'tab') {
        handled()
        if (!useReel.getState().nodes.some((n) => n.selected)) openMenuAtClick()
        return
      }
      if (key === 'v') return setHand(false)
      if (key === 'h') return setHand(true)
      if (key === '?') return setShortcuts(true)
    }
    const up = (e: KeyboardEvent) => { if (e.key === ' ') setSpace(false) }
    const paste = (e: ClipboardEvent) => {
      if (typing(e as unknown as KeyboardEvent) || useEdit.getState().nodeId) return
      const files = [...(e.clipboardData?.files ?? [])]
      const text = e.clipboardData?.getData('text/plain') ?? ''
      e.preventDefault()
      const centre = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
      if (files.length) void placeUploads(files, centre)
      else if (pastesAsText(text)) pasteText(text, centre)
      else pasteAt(over.current ? flowAtPointer() : clicked.current ? rf.screenToFlowPosition(clicked.current) : { x: centre.x + 50 * (pastes.current += 1), y: centre.y + 50 * pastes.current })
    }
    const copy = (e: ClipboardEvent) => {
      if (typing(e as unknown as KeyboardEvent) || useEdit.getState().nodeId || getSelection()?.toString() || !copySelection()) return
      e.clipboardData?.setData('text/plain', CLIP_MARK)
      e.preventDefault()
    }
    document.addEventListener('keydown', down)
    document.addEventListener('keyup', up)
    document.addEventListener('paste', paste)
    document.addEventListener('copy', copy)
    return () => {
      document.removeEventListener('keydown', down)
      document.removeEventListener('keyup', up)
      document.removeEventListener('paste', paste)
      document.removeEventListener('copy', copy)
    }
  }, [rf, flowStore, openMenuAtClick, flowAtPointer, setShortcuts])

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
    if (choice === 'upload') return void chooseFiles('image/*,video/*,audio/*', true).then((files) => placeUploads(files, at))
    if (choice === 'breakdown') return void pickFiles('video/*', false).then(([v]) => v && useTool.getState().open(addNode('video', at, { outputs: [v.url], name: v.name }), 'breakdown'))
    const describes = choice === 'text' && !!m.from?.source && nodeById(m.from.id)?.type === 'image'
    const fresh = describes ? { prompt: t('text.describePrompt') } : {}
    const id = choice === 'edit' ? addNode('video', at, editData()) : addNode(choice, at, fresh)
    if (!m.from) return
    const [source, target] = m.from.source ? [m.from.id, id] : [id, m.from.id]
    if (admitLink(source, target)) link(source, target)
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
    setLinking(false)
    if (dropped.current) {
      dropped.current = false
      return
    }
    if (state.isValid || !state.fromNode) return
    const p = 'changedTouches' in e ? e.changedTouches[0] : e
    const from = state.fromNode
    const over = rf.getIntersectingNodes({ ...rf.screenToFlowPosition({ x: p.clientX, y: p.clientY }), width: 1, height: 1 })
      .filter((n) => n.id !== from.id && n.type !== 'group' && n.id !== from.parentId).pop()
    if (over) {
      const [source, target] = state.fromHandle?.type === 'source' ? [from.id, over.id] : [over.id, from.id]
      if (admitLink(source, target)) link(source, target)
      return
    }
    setMenu({
      at: { x: p.clientX, y: p.clientY },
      anchor: 'point',
      flow: rf.screenToFlowPosition({ x: p.clientX, y: p.clientY }),
      from: { id: state.fromNode.id, source: state.fromHandle?.type === 'source' },
      dropped: true,
    })
  }, [rf, link])

  const emptyMediaAt = (at: XYPosition) => rf.getIntersectingNodes({ x: at.x, y: at.y, width: 1, height: 1 })
    .map((n) => nodeById(n.id))
    .find((n): n is ReelNode => !!n && (n.type === 'image' || n.type === 'video' || n.type === 'audio') && !n.data.outputs.length && !n.data.job && !n.data.op && !isEdit(n))

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    if (hand) return
    const at = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY })
    const preset = useTemplates.getState().list.find((tpl) => tpl.id === e.dataTransfer.getData(PRESET_MIME))
    if (preset) return void applyTemplate(preset, at)
    const folder = e.dataTransfer.getData(FOLDER_MIME)
    if (folder) {
      const held = useLibrary.getState().subjects.filter((s) => locationOf(s) === folder)
      const before = new Set(useReel.getState().nodes.map((n) => n.id))
      placeFiles(held.map((s) => ({ url: s.video ?? s.image, kind: s.video ? 'video' as const : 'image' as const, name: s.name, size: 0 })), at)
      groupNodes(useReel.getState().nodes.filter((n) => !before.has(n.id)).map((n) => n.id), e.dataTransfer.getData('text/plain'))
      return
    }
    const subject = useLibrary.getState().subjects.find((s) => s.id === e.dataTransfer.getData(SUBJECT_MIME))
    if (subject) {
      insertSubject(subject, at)
      return
    }
    const files = [...e.dataTransfer.files]
    if (files.some(isDocument)) attempt(placeDocuments(files, at))
    // one file dropped on an empty picture, video or audio node of its kind fills that node
    const target = emptyMediaAt(at)
    const media = files.filter((f) => !isDocument(f))
    if (target && media.length === 1 && kindOfFile(media[0].type) === target.type) attempt(uploadAll(media).then(([picked]) => fillWith(target.id, picked)))
    else void placeUploads(media, at)
  }

  const onNodeDragStart = (e: globalThis.MouseEvent | TouchEvent, node: Node) => {
    if (!e.altKey) return
    if (!node.selected) useReel.getState().setGraph(useReel.getState().nodes.map((n) => ({ ...n, selected: n.id === node.id })), useReel.getState().edges)
    stamp(e.ctrlKey || e.metaKey)
  }

  const onNodeDragStop = (_: unknown, __: Node, dragged: Node[]) => {
    const refused = settleDrag(dragged.map((n) => n.id))
    if (refused) toast(t(`board.${refused}`), true)
  }

  const onNodeDoubleClick = (e: MouseEvent, node: Node) => {
    const kept = nodeById(node.id)
    if (editing || !kept || NO_FOCUS.includes(kept.type!) || isEdit(kept) || (e.target as HTMLElement).closest(FOCUS_IGNORE)) return
    const card = (e.currentTarget as HTMLElement).querySelector('.cr-node-surface') ?? (e.currentTarget as HTMLElement)
    zoomToCard(rf, root.current!.getBoundingClientRect(), card)
  }

  const onNodeContextMenu = (e: MouseEvent, node: Node) => {
    e.preventDefault()
    const field = (e.target as HTMLElement).closest<HTMLElement>('[contenteditable="true"], input, textarea')
    if (field) return setContext({ at: { x: e.clientX, y: e.clientY }, field })
    if (editing || hand) return
    if (!node.selected) useReel.getState().setGraph(useReel.getState().nodes.map((n) => ({ ...n, selected: n.id === node.id })), useReel.getState().edges)
    setContext({ at: { x: e.clientX, y: e.clientY }, node: node as ReelNode })
  }

  const onPaneContextMenu = (e: MouseEvent | globalThis.MouseEvent) => {
    e.preventDefault()
    if (editing || hand) return
    setContext({ at: { x: e.clientX, y: e.clientY }, flow: rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }) })
  }

  const lookAround = () => {
    const box = root.current?.getBoundingClientRect()
    if (box) setLost(useReel.getState().nodes.length > 0 && noneInView(rf, box))
  }
  const panning = hand || space
  const gestures = useGestures(root, { editing: !!editing, panning, space })

  return (
    <div
      ref={root}
      className={`cr-canvas${panning ? ' is-hand' : ''}${linking ? ' is-linking' : ''}`}
      onPointerDownCapture={gestures.onPointerDownCapture}
      onDoubleClick={onDoubleClick}
      onDragOver={(e) => e.preventDefault()}
      onDrop={onDrop}
      onMouseMove={(e) => { pointer.current = { x: e.clientX, y: e.clientY }; over.current = true }}
      onMouseLeave={() => { over.current = false }}
    >
      <Flow
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onBeforeDelete={({ nodes }) => confirmKeyDelete(nodes)}
        onConnect={(c) => { if (!dropped.current && admitLink(c.source, c.target)) onConnect(c) }}
        onConnectStart={() => setLinking(true)}
        onConnectEnd={onConnectEnd}
        onNodeDragStart={onNodeDragStart}
        onPaneClick={(e) => { clicked.current = { x: e.clientX, y: e.clientY } }}
        onNodeDragStop={onNodeDragStop}
        onNodeDoubleClick={onNodeDoubleClick}
        isValidConnection={(c) => c.source !== c.target && !loops(c.source, c.target)}
        connectionRadius={80}
        selectionMode={SelectionMode.Partial}
        onNodeContextMenu={onNodeContextMenu}
        onPaneContextMenu={onPaneContextMenu}
        onEdgeContextMenu={(e, edge) => { e.preventDefault(); if (!editing) setContext({ at: { x: e.clientX, y: e.clientY }, edge }) }}
        defaultViewport={viewport}
        onMoveEnd={(_, v) => { setViewport(v); clearTimeout(looking.current); looking.current = setTimeout(lookAround, LOOK_MS) }}
        zoomOnDoubleClick={false}
        nodesDraggable={!editing && !hand}
        nodesConnectable={!editing && !hand}
        elementsSelectable={!editing && !hand}
        zoomOnPinch={!editing}
        panOnScrollSpeed={1}
        {...gestures.flow}
        snapToGrid={snap}
        snapGrid={[12, 12]}
        minZoom={MIN_ZOOM}
        maxZoom={8}
        deleteKeyCode={editing || hand ? null : ['Backspace', 'Delete']}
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
            onClick={(_, at) => glideTo(rf, root.current!.getBoundingClientRect(), at)}
            nodeColor="#525252"
            nodeBorderRadius={2}
            maskColor="rgba(255, 255, 255, 0.04)"
            maskStrokeColor="rgba(255, 255, 255, 0.35)"
            maskStrokeWidth={1}
            bgColor="transparent"
          />
        )}
        <SelectionOverlays editing={editing} />
        {linking && <LinkFeedback />}
        {menu?.dropped && menu.from && <PendingLink id={menu.from.id} source={menu.from.source} to={menu.flow} />}
      </Flow>
      {lost && !editing && (
        <div className="cr-view-hint">
          <span>{t('canvas.noneInView')}</span>
          <button onClick={() => { setLost(false); fitMain(rf.fitView) }}>{t('canvas.backToNodes')}</button>
        </div>
      )}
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
      <SettingsDialog />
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
