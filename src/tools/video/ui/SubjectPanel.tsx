import { useEffect, useState } from 'react'

import { deriveOp } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { videoDims } from '../../../platform/media'
import { brushMask, centerOf } from './markMasks'
import type { Op } from '../../ops'
import type { ReelNode } from '../../../canvas/store'
import { pickFiles } from '../../../ui/files'
import { IconClose } from '../../../ui/icons'
import { useTool } from '../../mode'
import { Go, Panel } from '../../ui/Panel'
import { HistoryPicker } from '../../image/ui/Replace'
import { MAX_MARKS, resetSubject, useSubject, type MarkPreview, type SubjectMark, type SubjectTool } from './SubjectMarks'
import { previewBusy, reading, useMarkPreviews } from './markPreview'

export type SubjectMode = 'remove' | 'modify' | 'replace'

const TOOLS: SubjectTool[] = ['point', 'box', 'brush', 'eraser']

function previewNote(p: MarkPreview, area: boolean, understanding: boolean): string {
  if (understanding) return t('sm.preview.reading')
  if (p.state === 'busy') return t(area ? 'sm.preview.reading' : 'sm.preview.busy')
  if (p.state === 'failed') return t('sm.preview.failed')
  if (area && p.whole === 'noAgent') return t('sm.preview.areaNoAgent')
  if (area && p.look) return t('sm.preview.area')
  if (p.whole === 'noAgent') return t('sm.preview.noAgent')
  if (p.whole === 'notFound') return t('sm.preview.notFound')
  return p.noun ? t('sm.preview.part', p.noun) : t('sm.preview.ready')
}

export function MarkRow({ mark, i, mode, active }: { mark: SubjectMark; i: number; mode: SubjectMode; active: boolean }) {
  const { marks, set } = useSubject()
  const [history, setHistory] = useState(false)
  const patch = (part: Partial<SubjectMark>) => set({ marks: marks.map((m, j) => (j === i ? { ...m, ...part } : m)) })
  const upload = async () => {
    const [file] = await pickFiles('image/*', false)
    if (file) patch({ image: file.url })
  }
  return (
    <div className={`cr-sm-row${active ? ' is-active' : ''}`} onClick={() => set({ active: i })}>
      <b>{i + 1}</b>
      {mode === 'modify' && <input placeholder={t('sm.describe')} value={mark.text} onChange={(e) => patch({ text: e.target.value })} />}
      {mode === 'replace' && (
        <span className="cr-sm-src">
          {mark.image ? <img src={mark.image} alt="" /> : t('sm.subject')}
          <button onClick={() => void upload()}>{t('sm.upload')}</button>
          <button onClick={() => setHistory(true)}>{t('sm.history')}</button>
        </span>
      )}
      {mode === 'remove' && <span className="cr-sm-src">{t('sm.markN', i + 1)}</span>}
      {mark.preview && (
        <small className={`cr-sm-state${mark.preview.state === 'failed' || mark.preview.whole ? ' is-warn' : ''}`} title={mark.preview.look ?? ''}>
          {previewNote(mark.preview, mode === 'modify' && (!!mark.box || mark.strokes.length > 0), mode === 'modify' && reading(mark))}
        </small>
      )}
      <button className="cr-sm-del" title={t('sm.removeMark')} onClick={(e) => { e.stopPropagation(); set({ marks: marks.filter((_, j) => j !== i), active: -1 }) }}><IconClose size={12} /></button>
      {history && <HistoryPicker kind="image" onClose={() => setHistory(false)} onPick={(src) => { setHistory(false); patch({ image: src }) }} />}
    </div>
  )
}

/** Remove the marked subjects, or replace each with a picture. Modifying a subject has its own panel (the clip edit). */
export function SubjectPanel({ node, src, mode }: { node: ReelNode; src: string; mode: 'remove' | 'replace' }) {
  const { marks, active, tool, size, set } = useSubject()
  const close = useTool((s) => s.close)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    resetSubject()
    useSubject.setState({ tool: 'point', seed: '' })
    const video = document.querySelector<HTMLVideoElement>(`.react-flow__node[data-id="${node.id}"] video`)
    video?.pause()
    if (video) video.currentTime = 0
    return resetSubject
  }, [node.id, mode])
  useMarkPreviews(src, mode)
  const finding = previewBusy(marks)
  const missing = mode === 'replace' && marks.some((m) => !m.image)
  const title = t(mode === 'remove' ? 'tools.removeObject' : `vt.subject.${mode}`)
  const go = async () => {
    setBusy(true)
    try {
      const [w, h] = await videoDims(src)
      const out: Extract<Op, { type: 'subjectEdit' }>['marks'] = []
      for (const m of marks) {
        const base = { text: m.text.trim(), ...(m.image ? { image: m.image } : {}) }
        if (m.strokes.length) out.push({ ...base, points: [centerOf(m)], mask: await brushMask(m, w, h) })
        else out.push({ ...base, points: m.points, ...(m.box ? { box: m.box } : {}) })
      }
      deriveOp(node, { type: 'subjectEdit', marks: out, ...(mode === 'remove' ? { remove: true } : {}) }, title, 'video')
      close()
    } finally {
      setBusy(false)
    }
  }
  return (
    <Panel title={title} className="cr-tp-video">
      <div className="cr-sm-tools cr-tp-chips">
        {TOOLS.map((k) => <button key={k} className={tool === k ? 'is-active' : ''} onClick={() => set({ tool: k })}>{t(`sm.tool.${k}`)}</button>)}
        {(tool === 'brush' || tool === 'eraser') && (
          <input
            type="range"
            min={0.005}
            max={0.1}
            step={0.005}
            value={size}
            aria-label={t('sm.size')}
            onChange={(e) => set({ size: Number(e.target.value) })}
          />
        )}
        <button disabled={!marks.length} onClick={resetSubject}>{t('vt.reset')}</button>
      </div>
      <div className="cr-tp-note">{mode === 'remove' ? t('sm.removeTip') : t('sm.markTip', MAX_MARKS)}</div>
      {marks.length > 0 && <div className="cr-sm-rows">{marks.map((m, i) => <MarkRow key={m.id} mark={m} i={i} mode={mode} active={i === active} />)}</div>}
      {missing && <div className="cr-tp-note is-error">{t('sm.needImage')}</div>}
      <Go label={t(finding ? 'sm.preview.wait' : 'vt.subject.submit')} disabled={busy || finding || !marks.length || missing} onClick={() => void go()} />
    </Panel>
  )
}
