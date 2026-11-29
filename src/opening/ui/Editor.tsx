import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { resumeOpening } from '../jobs'
import { resumeSplits } from '../layers'
import { loadPresets } from '../presets'
import { closeEditor, currentTab, editOpening, keepDraft, openEditor, openingOf, setTool, useOpening } from '../store'
import { currentOutput, nodeById, useReel, type ReelNode } from '../../canvas/store'
import { probe } from '../../timeline/sources'
import { ask } from '../../ui/ask'
import { useEscape } from '../../ui/escape'
import { IconBack, IconClose } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { AdjustCanvas, AdjustPanel } from './Adjust'
import { Keyframe } from './Keyframe'
import { LayerBar, LayerOverlay } from './Layers'
import { DesignTab, MotionTab } from './Sidebar'
import { Stage } from './Stage'
import { MergeBar, StageTools } from './StageTools'
import { TextLayers } from './TextLayers'
import { Versions } from './Versions'
import '../../styles/opening.css'

export function openOpening(node: ReelNode) {
  const video = currentOutput(node)
  if (!video) return toast(t('op.videoNotReady'), true)
  openEditor(node.id, video)
  resumeOpening(node.id)
  resumeSplits(node.id)
  void loadPresets()
}

async function exit() {
  const s = useOpening.getState()
  if (s.draftOf && s.texts.some((x) => x.text.trim()) && !(await ask({ title: t('op.exitConfirmTitle'), message: t('op.exitConfirmMessage'), confirm: t('op.exit') }))) return
  editOpening((o) => o)
  closeEditor()
}

function back() {
  const s = useOpening.getState()
  if (s.tool === 'text') keepDraft()
  else if (s.tool !== 'select') setTool('select')
  else if (s.recapture !== null) useOpening.setState({ step: 'editor', keyframeSec: s.recapture, recapture: null })
}

function Editor() {
  const nodeId = useOpening((s) => s.nodeId!)
  const video = useOpening((s) => s.video)
  const step = useOpening((s) => s.step)
  const tool = useOpening((s) => s.tool)
  const tab = useOpening(currentTab)
  const sub = useOpening((s) => s.tool !== 'select' || (s.step === 'keyframe' && s.recapture !== null))
  const alive = useReel((s) => s.nodes.some((n) => n.id === nodeId))
  useReel(() => openingOf(nodeId))
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    void probe(video).then(({ duration, width, height }) => {
      if (!width) {
        closeEditor()
        return toast(t('load.videoFailed'), true, { label: t('load.reopen'), run: () => { const node = nodeById(nodeId); if (node) openOpening(node) } })
      }
      useOpening.setState({ duration })
      setSize({ width, height })
    })
  }, [video])
  useEffect(() => { if (!alive) closeEditor() }, [alive])
  useEscape(() => (sub ? back() : void exit()))
  return createPortal(
    <div className="cr-op" role="dialog" aria-modal="true" aria-label={t('op.entry')} onPointerDown={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {sub
        ? <button className="cr-op-corner is-left" aria-label={t('op.back')} onClick={back}><IconBack size={18} /></button>
        : <button className="cr-op-corner is-right" aria-label={t('ask.cancel')} onClick={() => void exit()}><IconClose size={18} /></button>}
      {step === 'keyframe' ? <Keyframe width={size.width} height={size.height} /> : (
        <>
          <aside className={`cr-op-side${tool !== 'select' ? ' is-hidden' : ''}`} aria-hidden={tool !== 'select'} inert={tool !== 'select'}>
            <div className="cr-op-side-inner">{tab === 'design' ? <DesignTab /> : <MotionTab />}</div>
          </aside>
          <main className="cr-op-main">
            <Stage overlay={tool === 'text' ? <TextLayers /> : tool === 'adjust' ? <AdjustCanvas /> : tool === 'layer' ? <LayerOverlay /> : undefined} tools={<StageTools />} />
            {tool === 'text' ? <MergeBar /> : tool === 'adjust' ? <AdjustPanel /> : tool === 'layer' ? <LayerBar /> : <Versions />}
          </main>
        </>
      )}
    </div>,
    document.body,
  )
}

export function OpeningHost() {
  const nodeId = useOpening((s) => s.nodeId)
  return nodeId ? <Editor key={nodeId} /> : null
}
