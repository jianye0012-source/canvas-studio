import { useReactFlow, type Edge, type XYPosition } from '@xyflow/react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { copyNodes, duplicate, duplicateNode, groupSelection, markCopied, selectAll, ungroupSelection } from '../commands'
import { tidyCanvas, tidyWorkflow } from '../tidy'
import { pasteSystem, placeUploads } from '../paste'
import { download } from '../../platform/download'
import { canGenerate } from '../../generation/generate'
import { t } from '../../platform/i18n'
import { canRedo, canUndo, redo, undo } from '../undo'
import { run } from '../../generation/jobs'
import { addSubjectIn, loadFolders } from '../../library/assetFolders'
import { folderName, FolderTargets } from '../../library/ui/AssetTargets'
import { IconChevronRight } from '../../ui/icons'
import { canvasBlob, loadImage } from '../../platform/media'
import { rateNodes, ratingOf } from '../rating'
import { currentOutput, useReel, type ReelNode } from '../store'
import { chooseFiles } from '../../ui/files'
import { copyText, deleteFromMenu, expandOutputs, keepFirstOutput } from './nodeActions'
import { EdgeItems, GroupItems, OrderItems, SelectionItems } from './MenuExtras'
import { placeInGroup } from '../groupOps'
import { toast } from '../../ui/Toast'
import { usePano } from '../../tools/image/ui/PanoramaHost'
import { confirmRegenerate } from '../../script/ui/confirm'
import { Flyout, flyoutAt, type FlyoutAt } from './Flyout'
import '../../styles/canvas.css'
import '../../styles/library.css'

type At = { x: number; y: number }

export type ContextTarget = { at: At; node: ReelNode } | { at: At; flow: XYPosition } | { at: At; edge: Edge } | { at: At; field: HTMLElement }

const MARGIN = 12

async function copyImage(src: string) {
  const img = await loadImage(src)
  const c = document.createElement('canvas')
  c.width = img.naturalWidth
  c.height = img.naturalHeight
  c.getContext('2d')!.drawImage(img, 0, 0)
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': await canvasBlob(c) })])
}

interface Props {
  target: ContextTarget
  onClose: () => void
  onAdd: (at: { x: number; y: number }, flow: XYPosition) => void
}

export function ContextMenu({ target, onClose, onAdd }: Props) {
  const rf = useReactFlow()
  const centre = () => rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
  const tidyNode = async (node: ReelNode) => {
    const done = await tidyWorkflow(node.id)
    if (!done) return toast(t('arrange.cannotTidy'), true)
    setTimeout(() => void rf.fitView({ nodes: done.ids.map((id) => ({ id })), duration: 300, padding: 0.15 }), 50)
    toast(t(done.changed ? 'arrange.workflowTidied' : 'arrange.noChange'))
  }
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [sub, setSub] = useState<FlyoutAt | null>(null)

  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect()
    setPos({ left: Math.min(target.at.x, innerWidth - r.width - MARGIN), top: Math.min(target.at.y, innerHeight - r.height - MARGIN) })
  }, [target])

  useEffect(() => {
    const down = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  const item = (label: string, act: () => void, keys?: string, title?: string, disabled = !!title) => (
    <button className="cr-menu-item" title={title} disabled={disabled} onMouseEnter={() => setSub(null)} onClick={() => { onClose(); act() }}>
      <span>{label}</span>{keys && <kbd>{keys}</kbd>}
    </button>
  )

  const fieldItem = (label: string, act: () => void) => (
    <button className="cr-menu-item" onMouseDown={(e) => e.preventDefault()} onClick={() => { onClose(); act() }}><span>{label}</span></button>
  )

  let body
  if ('field' in target) {
    const field = target.field
    body = (
      <>
        {fieldItem(t('context.copy'), () => { field.focus(); document.execCommand('copy') })}
        {fieldItem(t('context.paste'), () => { field.focus(); void navigator.clipboard.readText().then((text) => document.execCommand('insertText', false, text)) })}
      </>
    )
  } else if ('edge' in target) body = <EdgeItems edge={target.edge} item={item} />
  else if ('node' in target) {
    const picked = useReel.getState().nodes.filter((n) => n.selected)
    const node = target.node
    const src = currentOutput(node)
    const image = src && node.type === 'image' ? src : null
    const panorama = Math.abs((node.data.aspect ?? 0) - 2) < 0.02
    const busy = !!node.data.job
    const many = node.data.outputs.length > 1 && (node.type === 'image' || node.type === 'video')
    const multi = picked.length > 1 && !!node.selected
    const rated = multi ? picked : [node]
    const taskId = node.data.job?.id ?? node.data.failedJob
    const ordered =!multi && (placeInGroup(node.id)?.count ?? 0) > 1
    const saveSubject = (target: string) => {
      onClose()
      void addSubjectIn({ name: node.data.name, kind: 'character', description: node.data.prompt, image: image! }, target).then(() => toast(t('context.subjectSaved', folderName(target))))
    }
    const openSubjects = (el: HTMLElement) => {
      setSub(flyoutAt(el))
      void loadFolders()
    }
    body = (
      <>
        {src && node.type !== 'text' && (
          <div className="cr-menu-rating">
            <span>{t('context.rating')}</span>
            {[1, 2, 3, 4, 5].map((v) => (
              <button key={v} className={v <= ratingOf(node) ? 'is-on' : ''} onClick={() => { onClose(); rateNodes(rated, v) }}>★</button>
            ))}
          </div>
        )}
        {picked.some((n) => !n.data.job && canGenerate(n)) && item(
          t('context.generate'),
          () => picked.forEach((n) => !n.data.job && canGenerate(n) && void confirmRegenerate(n).then((ok) => ok && run(n.id))),
          'Ctrl Enter',
        )}
        {image && item(t('menu.panorama'), () => usePano.setState({ node, src: image }), undefined, panorama ? undefined : t('menu.panoramaHint'), busy || !panorama)}
        {image && (
          <button className="cr-menu-item" disabled={busy} aria-haspopup="menu" aria-expanded={!!sub} onMouseEnter={(e) => openSubjects(e.currentTarget)} onClick={() => saveSubject('character')}>
            <span>{t('context.saveSubject')}</span><IconChevronRight size={12} />
          </button>
        )}
        {image && sub && !busy && <Flyout at={sub} className="cr-zoom-menu cr-lib-menu"><FolderTargets onPick={(id) => saveSubject(id!)} /></Flyout>}
        {item(t('menu.tidy'), () => void tidyNode(node), undefined, undefined, busy)}
        {many && item(t(node.type === 'image' ? 'parity.expandImages' : 'parity.expandVideos'), () => expandOutputs(node), undefined, undefined, busy)}
        {many && item(t(node.type === 'image' ? 'parity.deleteOtherImages' : 'parity.deleteOtherVideos'), () => keepFirstOutput(node), undefined, undefined, busy)}
        <div className="cr-menu-sep" />
        {node.type === 'group' && <><GroupItems node={node} item={item} /><div className="cr-menu-sep" /></>}
        {ordered && <><OrderItems node={node} item={item} /><div className="cr-menu-sep" /></>}
        {multi && <><SelectionItems picked={picked} item={item} /><div className="cr-menu-sep" /></>}
        {item(t('menu.copyNode'), () => { copyNodes(rated); markCopied() }, 'Ctrl C', undefined, busy)}
        {image && item(t('context.copyImage'), () => void copyImage(image).then(() => toast(t('parity.imageCopied')), () => toast(t('parity.copyFailed'), true)), undefined, undefined, busy)}
        {node.type === 'text' && node.data.text.trim() && item(t('parity.copyText'), () => copyText(node.data.text, 'parity.textCopied'), undefined, undefined, busy)}
        {item(t('menu.createCopy'), () => (multi ? duplicate() : duplicateNode(node)), 'Ctrl D')}
        {item(t('context.paste'), () => void pasteSystem(rf.screenToFlowPosition(target.at), centre()), 'Ctrl V', undefined, busy)}
        {picked.filter((n) => n.type !== 'group').length > 1 && item(t('context.group'), groupSelection, 'Ctrl G')}
        {picked.some((n) => n.type === 'group') && item(t('context.ungroup'), ungroupSelection, 'Ctrl Shift G')}
        {src && node.type !== 'text' && !multi && item(t('tools.download'), () => download(src))}
        {item(t('context.delete'), () => void (multi ? rf.deleteElements({ nodes: picked }) : deleteFromMenu(node, (nodes) => rf.deleteElements({ nodes }))), 'Delete')}
        <div className="cr-menu-sep" />
        {item(t('parity.copyJson'), () => copyText(JSON.stringify({ type: node.type, data: node.data }, null, 2), 'parity.jsonCopied'), undefined, undefined, busy)}
        {taskId && item(t('edgeMenu.copyTask'), () => copyText(taskId, 'edgeMenu.taskCopied'))}
      </>
    )
  } else {
    const flow = target.flow
    body = (
      <>
        {item(t('add.upload'), () => void chooseFiles('image/*,video/*,audio/*', true).then((files) => placeUploads(files, flow)))}
        {item(t('add.title'), () => onAdd(target.at, flow), 'Tab')}
        <div className="cr-menu-sep" />
        {item(t('keys.undo'), undo, 'Ctrl Z', undefined, !canUndo())}
        {item(t('keys.redo'), redo, 'Ctrl Shift Z', undefined, !canRedo())}
        <div className="cr-menu-sep" />
        {item(t('context.paste'), () => void pasteSystem(flow, centre()), 'Ctrl V')}
        {item(t('context.selectAll'), selectAll, 'Ctrl A')}
        {item(t('controls.tidy'), () => void tidyCanvas(rf.fitView).then((ok) => { if (!ok) toast(t('arrange.noChange')) }), 'Alt Shift F')}
      </>
    )
  }

  return createPortal(
    <div ref={ref} className="cr-popover cr-context" style={pos ?? { visibility: 'hidden', left: 0, top: 0 }}>{body}</div>,
    document.body,
  )
}
