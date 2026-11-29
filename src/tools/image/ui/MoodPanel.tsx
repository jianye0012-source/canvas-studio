import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { derive } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { defaultResolution } from '../../../generation/defaults'
import { fillPrompt, toolPrompt } from '../../../generation/toolPrompts'
import { currentOutput, type ReelNode } from '../../../canvas/store'
import { CropEditor } from './CropEditor'
import { IconClose } from '../../../ui/icons'
import { IconPortrait } from '../../ui/icons'
import { closestRatio } from './maskEdit'
import { Choice, EDIT_COUNTS, EDIT_RESOLUTIONS } from './MaskOptions'
import { useTool } from '../../mode'
import { Shell } from '../../ui/Bar'
import { addRole, cancelDetect, CENTER, COLS, EMOTIONS, manualAdd, MAX_ROLES, ROWS, sampleOf, startMood, stopMood, useMood, type Cell } from './moodState'
import '../../../styles/image-tools.css'

const nameOf = ({ row, col }: Cell) => t(`mood.e.${EMOTIONS[row * COLS + col]}`)

function EmotionGrid({ value, disabled, onChange }: { value: Cell; disabled: boolean; onChange: (c: Cell) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  const pick = (e: PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const col = Math.min(COLS - 1, Math.max(0, Math.round(((e.clientX - r.left) / r.width) * COLS - 0.5)))
    const row = Math.min(ROWS - 1, Math.max(0, Math.round(((e.clientY - r.top) / r.height) * ROWS - 0.5)))
    if (row !== value.row || col !== value.col) onChange({ row, col })
  }
  return (
    <div className={`cr-mood-grid${disabled ? ' is-off' : ''}${dragging ? ' is-dragging' : ''}`}>
      <span className="cr-mood-axis is-top">{t('mood.axis.high')}</span>
      <span className="cr-mood-axis is-bottom">{t('mood.axis.low')}</span>
      <span className="cr-mood-axis is-left">{t('mood.axis.pleasant')}</span>
      <span className="cr-mood-axis is-right">{t('mood.axis.unpleasant')}</span>
      <div
        ref={ref}
        className="cr-mood-cells"
        style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setDragging(true); pick(e) }}
        onPointerMove={(e) => { if (dragging) pick(e) }}
        onPointerUp={() => setDragging(false)}
        onPointerCancel={() => setDragging(false)}
      >
        {EMOTIONS.map((key, i) => {
          const [row, col] = [Math.floor(i / COLS), i % COLS]
          const on = row === value.row && col === value.col
          return <i key={key} className={`${on ? 'is-on' : ''}${!on && (row === value.row || col === value.col) ? ' is-line' : ''}`} />
        })}
      </div>
    </div>
  )
}

function Sample({ cell }: { cell: Cell }) {
  const src = sampleOf(EMOTIONS[cell.row * COLS + cell.col])
  return src ? <img src={src} alt="" /> : <span className="cr-mood-sample">{nameOf(cell)}</span>
}

export function MoodLayer() {
  const { phase, faces, size } = useMood()
  if (phase === 'detect') {
    return (
      <div className="cr-mood-detect nodrag nopan">
        <span>{t('face.detecting')}</span><i /><button onClick={cancelDetect}>{t('me.cancel')}</button>
      </div>
    )
  }
  if (phase !== 'pick' || !faces.length) return null
  const box = (b: number[]) => ({ left: `${(b[0] / size[0]) * 100}%`, top: `${(b[1] / size[1]) * 100}%`, width: `${((b[2] - b[0]) / size[0]) * 100}%`, height: `${((b[3] - b[1]) / size[1]) * 100}%` })
  return (
    <div className="cr-mood-pick nodrag nopan">
      <svg preserveAspectRatio="none">
        <defs>
          <mask id="cr-mood-holes">
            <rect width="100%" height="100%" fill="white" />
            {faces.map((b) => <rect key={b.join()} x={box(b).left} y={box(b).top} width={box(b).width} height={box(b).height} rx="6" fill="black" />)}
          </mask>
        </defs>
        <rect width="100%" height="100%" fill="black" fillOpacity="0.35" mask="url(#cr-mood-holes)" />
      </svg>
      {faces.map((b) => <button key={b.join()} style={box(b)} aria-label={t('face.pickHint')} onClick={() => void addRole(b)} />)}
    </div>
  )
}

export function MoodTop({ node }: { node: ReelNode }) {
  const { phase, faces } = useMood()
  const close = useTool((s) => s.close)
  if (phase !== 'pick') return null
  return (
    <Shell id={node.id}>
      <button className="cr-tb-icon" title={t('me.cancel')} aria-label={t('me.cancel')} onClick={close}><IconClose size={12} /></button>
      <span className="cr-tb-sep" />
      <span className="cr-tb-icon" title={t('pt.mood')}><IconPortrait /></span>
      <span className="cr-tb-sep" />
      <span className="cr-tb-label">{faces.length ? t('face.pickHint') : t('face.empty')}</span>
      <button className="cr-tb-btn" onClick={() => void manualAdd()}><span>{t('face.manual')}</span></button>
    </Shell>
  )
}

export function MoodPanel({ node }: { node: ReelNode }) {
  const { phase, roles, active, saving, size, set } = useMood()
  const close = useTool((s) => s.close)
  const src = currentOutput(node)!
  const [resolution, setResolution] = useState(defaultResolution)
  const [count, setCount] = useState(1)
  useEffect(() => {
    void startMood(src)
    return stopMood
  }, [src])
  if (phase === 'crop') {
    return (
      <CropEditor
        src={src}
        focusable={false}
        onClose={() => set({ phase: roles.length ? 'panel' : 'pick' })}
        onApply={(b) => void addRole([Math.round(b.x * size[0]), Math.round(b.y * size[1]), Math.round((b.x + b.w) * size[0]), Math.round((b.y + b.h) * size[1])])}
      />
    )
  }
  if (phase !== 'panel') return null
  const emotion = roles[active]?.emotion ?? CENTER
  const disabled = !roles.length
  const go = () => {
    const names = roles.map((r) => nameOf(r.emotion))
    const parts = roles.map((r, i) => fillPrompt(toolPrompt('mood.face', t('p2.mood.prompt')), { 0: String(i + 2), 1: `[${r.bbox.join(',')}]`, 2: names[i] }))
    const ratio = closestRatio(size[0], size[1], ['1:1', '9:16', '16:9', '3:4', '4:3', '3:2', '2:3', '4:5', '5:4', '21:9'])
    close()
    derive(node, 'image', {
      op: { type: 'mood', refs: roles.map((r) => r.url), count, ratio, resolution },
      prompt: fillPrompt(toolPrompt('mood', t('p2.mood.main')), { 0: parts.join(t('p2.mood.sep')) }),
      name: `${t('mood.nodeName')}-${names[0]}`,
    })
  }
  return (
    <div className="cr-mood">
      <header>
        <span>
          <button className="cr-xp-close" title={t('tb.close')} onClick={close}><IconClose size={12} /></button>
          <i />
          <b>{t('pt.mood')}</b>
        </span>
        <span>
          <Choice values={EDIT_RESOLUTIONS} value={resolution} label={(r) => r} onPick={setResolution} />
          <Choice values={EDIT_COUNTS} value={count} label={(n) => t('me.countN', n)} onPick={setCount} />
          <button className="cr-me-go" disabled={disabled || saving} title={disabled ? t('p2.mood.needRole') : saving ? t('p2.mood.saving') : undefined} onClick={go}>{t('tools.generate')}</button>
        </span>
      </header>
      <div className="cr-mood-roles">
        {roles.map((r, i) => (
          <button key={r.url} className={i === active ? 'is-active' : ''} onClick={() => set({ active: i })}>
            <img src={r.url} alt="" />{t('face.role', i + 1)}
            <em onClick={(e) => { e.stopPropagation(); set({ roles: roles.filter((_, j) => j !== i), active: Math.max(0, active > i ? active - 1 : active) }) }}><IconClose size={10} /></em>
          </button>
        ))}
        <button className="cr-mood-add" title={roles.length >= MAX_ROLES ? t('p2.mood.limit', MAX_ROLES) : undefined} onClick={() => void manualAdd()}>{t('p2.mood.manualAdd')}</button>
      </div>
      <div className="cr-mood-body">
        <Sample cell={emotion} />
        <i />
        <EmotionGrid value={emotion} disabled={disabled} onChange={(c) => set({ roles: roles.map((r, j) => (j === active ? { ...r, emotion: c } : r)) })} />
      </div>
      <footer>{disabled ? <span>{t('p2.mood.needRole')}</span> : <><b>{t('mood.locate')}</b><span>{nameOf(emotion)}</span></>}</footer>
    </div>
  )
}
