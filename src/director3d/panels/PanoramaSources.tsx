import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { uploadFile } from '../../platform/gateway/api'
import { imageDims } from '../../platform/media'
import { t } from '../../platform/i18n'
import { run } from '../../generation/jobs'
import { BASE, sizeFor } from '../../canvas/layout'
import { nodeById, useReel, type NodePatch } from '../../canvas/store'
import { IconClose, IconHistory, IconSpark } from '../../ui/icons'
import { HistoryGrid } from '../import/HistoryGrid'
import type { PanoramaSource } from '../model'
import { useDirector } from '../store'
import '../../styles/d3import.css'

const GAP = 120

function attach(nodeId: string, data: NodePatch, source: PanoramaSource): string | null {
  const director = nodeById(nodeId)
  if (!director) return null
  const [w] = sizeFor(2)
  const { addNode, link, setGraph } = useReel.getState()
  const id = addNode('image', { x: director.position.x - w - GAP, y: director.position.y }, { aspect: 2, ...data })
  const { nodes, edges } = useReel.getState()
  setGraph(nodes.map((n) => (n.id === id ? { ...n, selected: false } : n)), edges.filter((e) => e.target !== nodeId))
  link(id, nodeId)
  useReel.getState().patch(nodeId, { panorama: { url: data.outputs?.[0] ?? '', source, nodeId: id } })
  return id
}

async function generate(nodeId: string, reference: string) {
  const id = attach(nodeId, { op: { type: 'panorama' }, name: t('d3i.pano.aiName') }, 'image_to_panorama')
  const pano = id && nodeById(id)
  if (!pano) return
  const [rw, rh] = await imageDims(reference).catch((): [number, number] => [BASE, BASE])
  const [w] = sizeFor(rw / rh)
  const { addNode, link } = useReel.getState()
  const ref = addNode('image', { x: pano.position.x - w - GAP, y: pano.position.y }, { outputs: [reference], name: t('d3i.pano.reference'), aspect: rw / rh })
  link(ref, id)
  void run(id)
}

function SourceDialog({ ai, onClose }: { ai: boolean; onClose: () => void }) {
  const nodeId = useDirector((s) => s.nodeId)!
  const [picked, setPicked] = useState('')
  const [uploading, setUploading] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const upload = async (file: File | undefined) => {
    if (!file) return
    setUploading(true)
    try { setPicked(await uploadFile(file, file.name)) } finally { setUploading(false) }
  }
  const apply = (url: string) => {
    if (ai) void generate(nodeId, url)
    else attach(nodeId, { outputs: [url], name: t('d3i.pano.historyName') }, 'generation_history')
    useDirector.getState().notify(t(ai ? 'd3i.pano.generating' : 'd3.panoramaConnected'))
    onClose()
  }
  return createPortal(
    <div className="cr-dialog-mask cr-d3i-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cr-d3i cr-d3i-pano" role="dialog" aria-label={t(ai ? 'd3i.pano.ai' : 'd3i.pano.history')}>
        <header>
          <b>{t(ai ? 'd3i.pano.ai' : 'd3i.pano.history')}</b>
          <button className="cr-d3i-close" title={t('d3i.close')} onClick={onClose}><IconClose size={14} /></button>
        </header>
        <div className="cr-d3i-body">
          {ai && <p className="cr-d3i-pano-hint">{t('d3i.pano.aiHint')}</p>}
          <input ref={input} type="file" accept="image/*" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
          {ai && !picked && <button className="cr-d3i-small" disabled={uploading} onClick={() => input.current?.click()}>{uploading ? t('d3i.analyzing') : t('d3i.clickUpload')}</button>}
          <div className="cr-d3i-box"><HistoryGrid picked={picked} onPick={(url) => (ai ? setPicked(url) : url && apply(url))} /></div>
        </div>
        {ai && (
          <footer>
            <span>{t('d3i.pano.closeHint')}</span>
            <button className="cr-d3i-go" disabled={!picked} onClick={() => apply(picked)}>{t('d3i.pano.generate')}</button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  )
}

export function PanoramaSources() {
  const [open, setOpen] = useState<'history' | 'ai' | null>(null)
  return (
    <>
      <button className="d3-list-item" onClick={() => setOpen('history')}><IconHistory size={16} /><span>{t('d3i.pano.history')}</span></button>
      <button className="d3-list-item" onClick={() => setOpen('ai')}><IconSpark /><span>{t('d3i.pano.ai')}</span></button>
      {open && <SourceDialog ai={open === 'ai'} onClose={() => setOpen(null)} />}
    </>
  )
}
