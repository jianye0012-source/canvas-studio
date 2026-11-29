import { useState, type MouseEvent } from 'react'

import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { GREEN } from '../matting/graph'
import type { ReelNode } from '../../../canvas/store'
import { pickFiles } from '../../../ui/files'
import { useTool } from '../../mode'
import { Chips, Go, Panel } from '../../ui/Panel'
import '../../../styles/video-tools.css'

type Subject = 'auto' | 'text' | 'click'
type Backdrop = 'transparent' | 'green' | 'black' | 'color' | 'image'

const SUBJECTS: Subject[] = ['auto', 'text', 'click']
const BACKDROPS: Backdrop[] = ['transparent', 'green', 'black', 'color', 'image']

function PointPicker({ src, points, onChange }: { src: string; points: [number, number][]; onChange: (p: [number, number][]) => void }) {
  const add = (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    onChange([...points, [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]])
  }
  return (
    <div className="cr-mt-pick" onClick={add}>
      <video src={src} muted preload="auto" />
      {points.map(([x, y], i) => (
        <span
          key={i}
          className="cr-mt-dot"
          style={{ left: `${x * 100}%`, top: `${y * 100}%` }}
          onClick={(e) => { e.stopPropagation(); onChange(points.filter((_, j) => j !== i)) }}
        />
      ))}
    </div>
  )
}

export function MattingPanel({ node, src }: { node: ReelNode; src: string }) {
  const close = useTool((s) => s.close)
  const [subject, setSubject] = useState<Subject>('auto')
  const [target, setTarget] = useState('')
  const [points, setPoints] = useState<[number, number][]>([])
  const [backdrop, setBackdrop] = useState<Backdrop>('transparent')
  const [color, setColor] = useState('#2b6cff')
  const [image, setImage] = useState('')
  const upload = async () => {
    const [file] = await pickFiles('image/*', false)
    if (file) setImage(file.url)
  }
  const ready = (subject !== 'text' || target.trim()) && (subject !== 'click' || points.length) && (backdrop !== 'image' || image)
  const go = () => {
    close()
    deriveOp(node, {
      type: 'matting',
      target: subject === 'text' ? target.trim() : '',
      points: subject === 'click' ? points : [],
      ...(backdrop === 'image' ? { image } : backdrop === 'transparent' ? {} : { color: backdrop === 'black' ? '#000000' : backdrop === 'color' ? color : GREEN }),
    }, label('pav.mattingName', node.data.name), 'video')
  }
  return (
    <Panel title={t('media.matting')} className="cr-tp-video">
      <h4>{t('media.matting.subject')}</h4>
      <Chips values={SUBJECTS} value={subject} label={(v) => t(`media.matting.subject.${v}`)} onPick={setSubject} />
      {subject === 'text' && <input className="cr-side-search cr-tp-input" autoFocus placeholder={t('media.matting.targetHint')} value={target} onChange={(e) => setTarget(e.target.value)} />}
      {subject === 'click' && (
        <>
          <PointPicker src={src} points={points} onChange={setPoints} />
          <div className="cr-tp-note">{t('media.matting.clickHint')}</div>
        </>
      )}
      <h4>{t('media.matting.backdrop')}</h4>
      <Chips values={BACKDROPS} value={backdrop} label={(v) => t(v === 'transparent' ? 'pav.backdrop.transparent' : `media.matting.backdrop.${v}`)} onPick={setBackdrop} />
      {backdrop === 'color' && <label className="cr-tp-toggle"><input type="color" value={color} onChange={(e) => setColor(e.target.value)} />{color}</label>}
      {backdrop === 'image' && (
        <button className="cr-mt-upload" onClick={() => void upload()}>
          {image ? <img src={image} alt="" /> : t('media.matting.upload')}
        </button>
      )}
      <Go disabled={!ready} onClick={go} />
    </Panel>
  )
}
