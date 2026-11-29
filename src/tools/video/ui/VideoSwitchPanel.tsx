import { useState } from 'react'

import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import type { ReelNode } from '../../../canvas/store'
import { pickFiles } from '../../../ui/files'
import { IconClose } from '../../../ui/icons'
import { useTool } from '../../mode'
import { Chips, Go, Panel } from '../../ui/Panel'
import { HistoryPicker } from '../../image/ui/Replace'
import '../../../styles/video-tools.css'

const MAX_IMAGES = 3

export function VideoSwitchPanel({ node }: { node: ReelNode }) {
  const { open, close } = useTool()
  const [images, setImages] = useState<string[]>([])
  const [text, setText] = useState('')
  const [control, setControl] = useState<'pose' | 'depth'>('pose')
  const [history, setHistory] = useState(false)
  const full = images.length >= MAX_IMAGES
  const upload = async () => {
    const files = await pickFiles('image/*', true)
    setImages([...images, ...files.map((f) => f.url)].slice(0, MAX_IMAGES))
  }
  const go = () => {
    close()
    deriveOp(node, { type: 'videoSwitch', images, text: text.trim(), control }, label('vs.name', node.data.name), 'video')
  }
  return (
    <Panel title={t('vs.title')} className="cr-tp-video">
      <div className="cr-tp-chips">
        <button className="is-active">{t('vs.motion')}</button>
        <button onClick={() => open(node.id, 'subjectReplace')}>{t('vs.swap')}</button>
      </div>
      <div className="cr-tp-note">{t('vs.motionTip')}</div>
      <h4>{t('vs.materials')}</h4>
      <div className="cr-vs-images">
        {images.map((src, i) => (
          <span key={src} className="cr-vs-image">
            <img src={src} alt="" />
            <button title={t('vs.removeImage')} onClick={() => setImages(images.filter((_, j) => j !== i))}><IconClose size={10} /></button>
          </span>
        ))}
        {!full && <button className="cr-vs-add" onClick={() => void upload()}>{t('vs.upload')}</button>}
        {!full && <button className="cr-vs-add" onClick={() => setHistory(true)}>{t('vs.history')}</button>}
      </div>
      <h4>{t('vs.control')}</h4>
      <Chips values={['pose', 'depth'] as const} value={control} label={(v) => t(`vt.motion.${v}`)} onPick={setControl} />
      <textarea className="cr-tp-prompt" placeholder={t('vs.prompt')} value={text} onChange={(e) => setText(e.target.value)} />
      {!images.length && <div className="cr-tp-note is-error">{t('vs.needImage')}</div>}
      <Go label={t('vs.go')} disabled={!images.length} onClick={go} />
      {history && <HistoryPicker kind="image" onClose={() => setHistory(false)} onPick={(src) => { setHistory(false); setImages([...images, src].slice(0, MAX_IMAGES)) }} />}
    </Panel>
  )
}
