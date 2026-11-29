import { useEffect, useMemo, useState } from 'react'

import { deriveOp, label } from '../../../../canvas/derive'
import { currentOutput, nodeById, useReel, type ReelNode } from '../../../../canvas/store'
import { run } from '../../../../generation/jobs'
import { t } from '../../../../platform/i18n'
import { mediaInfo, type MediaInfo } from '../../../../platform/mediaInfo'
import { uploadCanvas } from '../../../../platform/media'
import { useTool } from '../../../mode'
import { Chips, Go, Panel, ToolSlider } from '../../../ui/Panel'
import { handedInstruction } from '../../regionEdit'
import { MAX_MARKS, resetSubject, useSubject, type SubjectMark, type SubjectTool } from '../../ui/SubjectMarks'
import { MarkRow } from '../../ui/SubjectPanel'
import { markMask, previewBusy, reading, useMarkPreviews } from '../../ui/markPreview'
import { boxMask, brushMask } from '../../ui/markMasks'
import { areaOf, frameTime, grabFrameAt, type Area } from '../derive'
import { DEFAULT_ENGINE } from '../op'
import { windowsOf, type ClipMode, type Engine, type PartMark } from '../plan'
import { FramePair } from './FramePair'

const TOOLS: SubjectTool[] = ['point', 'box', 'brush', 'eraser']
const ENGINE_KEY = 'comfyreel.editEngine'
const ENGINES: Engine[] = ['vace', 'h3']

function savedEngine(): Engine {
  try { return (localStorage.getItem(ENGINE_KEY) as Engine) || DEFAULT_ENGINE } catch { return DEFAULT_ENGINE }
}

/** The reference-frame node made for each clip in this session, so the panel picks up where it left off when opened again. */
const frames = new Map<string, string>()

const modeOf = (marks: SubjectMark[]): ClipMode => (!marks.length ? 'whole' : marks.every((m) => !m.box && !m.strokes.length) ? 'part' : 'area')

const instructionOf = (marks: SubjectMark[], whole: string) =>
  (marks.length ? [...new Set(marks.map((m) => m.text.trim()).filter(Boolean))].join('；') : whole.trim())

/** What the edited frame depends on besides the instruction: where each mark is and the part found for it. */
const marksKey = (marks: SubjectMark[]) => JSON.stringify(marks.map((m) => [m.points, m.box ?? null, m.strokes.length, m.preview?.state ?? '', m.preview?.noun ?? '', m.preview?.scope ?? null]))

/** Whether a mask picture marks anything at all. */
function marksSomething(c: HTMLCanvasElement): boolean {
  const { data } = c.getContext('2d')!.getImageData(0, 0, c.width, c.height)
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) return true
  return false
}

/** The marks as one mask picture on the reference frame: found parts for clicks, the box or the strokes for the rest. */
async function marksMask(marks: SubjectMark[], w: number, h: number): Promise<string | undefined> {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const g = c.getContext('2d')!
  for (const m of marks) {
    const part = markMask(m.id)
    if (part && !m.box && !m.strokes.length) g.drawImage(part, 0, 0, w, h)
    else if (m.box || m.strokes.length) {
      const img = new Image()
      img.src = await (m.strokes.length ? brushMask(m, w, h) : boxMask(m.box!, w, h))
      await img.decode()
      g.drawImage(img, 0, 0, w, h)
    }
  }
  // an edit pasted back into an empty region would come out unchanged: refuse it instead of showing it as a result
  if (!marksSomething(c)) throw new Error(t('ce.emptyRegion'))
  return uploadCanvas(c, 'edit-marks.png')
}

const partsOf = (marks: SubjectMark[]): PartMark[] => marks.map((m) => ({
  points: m.points, text: m.text.trim(),
  ...(m.preview?.noun && m.preview.scope ? { noun: m.preview.noun, scope: m.preview.scope } : {}), ...(m.preview?.look ? { look: m.preview.look } : {}),
}))

export function EditPanel({ node, src }: { node: ReelNode; src: string }) {
  const { marks, active, tool, size, set } = useSubject()
  const close = useTool((s) => s.close)
  const [whole, setWhole] = useState('')
  const [at, setAt] = useState(0)
  const [info, setInfo] = useState<MediaInfo | null>(null)
  const [engine, setEngine] = useState<Engine>(savedEngine)
  const [frameId, setFrameId] = useState(() => frames.get(node.id) ?? '')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [area, setArea] = useState<{ key: string; area?: Area; failed?: string } | null>(null)
  const frameNode = useReel((s) => s.nodes.find((n) => n.id === frameId))
  const custom = false
  useEffect(() => {
    resetSubject()
    const handed = handedInstruction(node.id)
    useSubject.setState({ tool: 'point', seed: handed })
    setWhole(handed)
    void mediaInfo(src).then(setInfo, () => setInfo(null))
    return resetSubject
  }, [node.id, src])
  useEffect(() => {
    const video = document.querySelector<HTMLVideoElement>(`.react-flow__node[data-id="${node.id}"] video`)
    video?.pause()
    if (video && info) video.currentTime = frameTime(at, info.fps)
  }, [node.id, at, info])
  useMarkPreviews(src, 'modify', at)
  const mode = modeOf(marks)
  const text = instructionOf(marks, whole)
  const op = frameNode?.data.op?.type === 'firstFrame' ? frameNode.data.op : undefined
  const edited = frameNode ? currentOutput(frameNode) : undefined
  const running = !!frameNode?.data.job
  const marked = marksKey(marks)
  const stale = !op || op.text !== text || op.at !== at || (op.marks ?? marksKey([])) !== marked
  const unfound = marks.some((m) => m.preview?.state === 'failed')
  const areaKey = `${edited}|${mode}|${marks.map((m) => m.id).join(',')}`
  const finding = previewBusy(marks) || marks.some(reading)
  const missing = mode === 'whole' ? !text : marks.some((m) => !m.text.trim())
  useEffect(() => {
    if (!edited || !op?.frame || !info || mode === 'part' || stale || area?.key === areaKey) return
    setArea({ key: areaKey })
    void (async () => {
      const hint = mode === 'area' ? await marksMask(marks, info.width, info.height) : undefined
      return areaOf(src, op.frame!, edited, at, info.fps, info.frames, [info.width, info.height], hint)
    })().then((found) => setArea((a) => (a?.key === areaKey ? { key: areaKey, area: found } : a)), (e: unknown) => {
      setArea((a) => (a?.key === areaKey ? { key: areaKey, failed: e instanceof Error ? e.message : String(e) } : a))
    })
  }, [edited, op?.frame, info, mode, stale, areaKey])
  const found = area?.key === areaKey ? area : null
  const windows = useMemo(() => (info ? windowsOf(info.frames, at, mode === 'whole' ? 'h3' : engine).length : 1), [info, at, mode, engine])

  const editFrame = async () => {
    if (!info) return
    setBusy(t('ce.grabbing'))
    setError('')
    try {
      const frame = await grabFrameAt(src, at, info.fps)
      const mask = mode === 'part' ? await marksMask(marks, info.width, info.height) : undefined
      const next = { type: 'firstFrame' as const, text, at, marks: marked, frame, ...(mask ? { mask } : {}) }
      const existing = frameId && nodeById(frameId)
      if (existing) {
        useReel.getState().patch(frameId, { op: next })
        void run(frameId)
      } else {
        const id = deriveOp(node, next, label('ce.frameName', node.data.name), 'image')
        // the new node would take the selection, and with it this panel: the clip stays selected
        const { nodes, edges, setGraph } = useReel.getState()
        setGraph(nodes.map((n) => ({ ...n, selected: n.id === node.id })), edges)
        frames.set(node.id, id)
        setFrameId(id)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy('')
    }
  }
  const apply = () => {
    if (!op || !edited || !frameId) return
    const clip = {
      type: 'clipEdit' as const, mode, text, at, frame: op.frame, ...(mode === 'whole' ? {} : { engine }),
      ...(mode === 'part' ? { parts: partsOf(marks) } : {}),
      ...(mode === 'area' && marks.length === 1 && marks[0].preview?.look ? { look: marks[0].preview.look } : {}),
      ...(found?.area ? { area: found.area } : {}),
    }
    const id = deriveOp(node, clip, label('ce.resultName', node.data.name), 'video', false)
    useReel.getState().link(frameId, id)
    void run(id)
    close()
  }
  const pick = (v: Engine) => {
    setEngine(v)
    try { localStorage.setItem(ENGINE_KEY, v) } catch { }
  }
  const pickFrame = (v: number) => {
    resetSubject()
    setAt(v)
  }
  const ready = !!edited && !running && !stale && (mode === 'part' || !!found?.area) && (mode !== 'area' || (!!found?.area?.region && !found.area.moving))
  return (
    <Panel title={t('vt.subject.modify')} className="cr-tp-video cr-ce">
      <div className="cr-sm-tools cr-tp-chips">
        {TOOLS.map((k) => <button key={k} className={tool === k ? 'is-active' : ''} onClick={() => set({ tool: k })}>{t(`sm.tool.${k}`)}</button>)}
        {(tool === 'brush' || tool === 'eraser') && (
          <input type="range" min={0.005} max={0.1} step={0.005} value={size} aria-label={t('sm.size')} onChange={(e) => set({ size: Number(e.target.value) })} />
        )}
        <button disabled={!marks.length && !frameId} onClick={() => { resetSubject(); frames.delete(node.id); setFrameId('') }}>{t('vt.reset')}</button>
      </div>
      <div className="cr-tp-note">{t('ce.tip', MAX_MARKS)}</div>
      {info && info.frames > 1 && (
        <ToolSlider label={t('ce.refFrame')} min={0} max={info.frames - 1} value={at} onChange={pickFrame} shown={t('ce.frameN', at + 1)} />
      )}
      {marks.length > 0 && <div className="cr-sm-rows">{marks.map((m, i) => <MarkRow key={m.id} mark={m} i={i} mode="modify" active={i === active} />)}</div>}
      {!marks.length && <textarea className="cr-ce-whole" placeholder={t('ce.wholePlaceholder')} value={whole} onChange={(e) => setWhole(e.target.value)} />}
      {edited && op?.frame && <FramePair before={op.frame} after={edited} region={found?.area?.footprint ?? found?.area?.region} stale={stale} />}
      {running && <div className="cr-tp-note">{t('ce.editing')}</div>}
      {edited && !running && stale && <div className="cr-tp-note is-warn">{t('ce.stale')}</div>}
      {edited && !running && !stale && <AreaNotes mode={mode} area={found} windows={windows} />}
      {edited && !running && !stale && mode !== 'whole' && !custom && <Chips values={ENGINES} value={engine} label={(v) => t(`ce.engine.${v}`)} onPick={pick} />}
      {edited && !running && !stale && mode === 'whole' && !custom && <div className="cr-tp-note">{t('ce.wholeSlow')}</div>}
      {(error || frameNode?.data.error) && <div className="cr-tp-note is-error">{error || frameNode?.data.error}</div>}
      {missing && marks.length > 0 && <div className="cr-tp-note is-error">{t('sm.needText')}</div>}
      {unfound && <div className="cr-tp-note is-error">{t('ce.unfound')}</div>}
      <div className="cr-ce-actions">
        <Go
          label={busy || t(finding ? 'sm.preview.wait' : edited && !stale ? 'ce.regenerate' : 'ce.editFrame')}
          disabled={!!busy || running || finding || missing || unfound || !info}
          onClick={() => void editFrame()}
        />
        {edited && !stale && <Go label={t('ce.apply')} disabled={!ready} onClick={apply} />}
      </div>
    </Panel>
  )
}

function AreaNotes({ mode, area, windows }: { mode: ClipMode; area: { area?: Area; failed?: string } | null; windows: number }) {
  const notes: [string, string?][] = []
  if (mode !== 'part') {
    if (!area || (!area.area && !area.failed)) notes.push([t('ce.finding')])
    else if (area.failed) notes.push([area.failed, 'is-error'])
    else if (!area.area!.region) notes.push(mode === 'area' ? [t('ce.noChange'), 'is-error'] : [t('ce.wholeFrame')])
    else {
      notes.push([t('ce.share', Math.round(area.area!.share * 100))])
      if (area.area!.front.length) notes.push([t('ce.front', area.area!.front.length)])
      if (area.area!.moving) notes.push(mode === 'area' ? [t('ce.needStill'), 'is-error'] : [t('ce.movingWhole'), 'is-warn'])
    }
  }
  if (windows > 1) notes.push([t('ce.windows', windows)])
  return <>{notes.map(([text, cls], i) => <div key={i} className={`cr-tp-note${cls ? ` ${cls}` : ''}`}>{text}</div>)}</>
}
