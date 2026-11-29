import { useEffect, useState } from 'react'

import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { videoDims } from '../../../platform/media'
import type { ReelNode } from '../../../canvas/store'
import { IconArrowUp, IconClose, IconRedo, IconUndo } from '../../../ui/icons'
import { IconBtn, Sep } from '../../ui/Bar'
import { IconBox } from '../../ui/icons'
import { resetMarks, useRegionMarks } from './RegionLayer'
import { useTool } from '../../mode'
import { Chips, Go, Panel } from '../../ui/Panel'
import '../../../styles/video-tools.css'

const HD_MAX_SECONDS = 30
const SIZE_KEY = 'comfyreel.motionSize'

function savedSize(): 480 | 720 {
  try { return localStorage.getItem(SIZE_KEY) === '720' ? 720 : 480 } catch { return 480 }
}

function saveSize(size: 480 | 720) {
  try { localStorage.setItem(SIZE_KEY, String(size)) } catch { }
}

export function MotionPanel({ node, src }: { node: ReelNode; src: string }) {
  const close = useTool((s) => s.close)
  const [kind, setKind] = useState<'depth' | 'pose'>('depth')
  const [size, setSize] = useState<480 | 720>(savedSize)
  const [length, setLength] = useState(0)
  useEffect(() => { if (src) videoDims(src).then(([, , d]) => setLength(d), () => setLength(0)) }, [src])
  const long = length > HD_MAX_SECONDS
  const pick = (v: 480 | 720) => {
    setSize(v)
    saveSize(v)
  }
  const go = () => {
    close()
    deriveOp(node, { type: 'motion', kind, size: long ? 480 : size }, `${t(`vt.motion.${kind}`)}-${node.data.name}`, 'video')
  }
  return (
    <Panel title={t('vt.motion')} className="cr-tp-small">
      <h4>{t('vt.motion.kind')}</h4>
      <Chips values={['depth', 'pose'] as const} value={kind} label={(v) => t(`vt.motion.${v}`)} onPick={setKind} />
      <h4>{t('vt.motion.size')}</h4>
      <div className="cr-tp-chips">
        {([480, 720] as const).map((v) => (
          <button
            key={v}
            className={(long ? 480 : size) === v ? 'is-active' : ''}
            disabled={v === 720 && long}
            title={v === 720 && long ? t('vt.motion.hdLimit', HD_MAX_SECONDS) : undefined}
            onClick={() => pick(v)}
          >{v} P</button>
        ))}
      </div>
      <Go label={t('vt.motion.go')} onClick={go} />
    </Panel>
  )
}

export function RegionBar({ node, smart = false }: { node: ReelNode; smart?: boolean }) {
  const { boxes, undone, drawing, set } = useRegionMarks()
  const close = useTool((s) => s.close)
  useEffect(() => {
    if (!smart) useRegionMarks.setState({ drawing: true })
    return resetMarks
  }, [smart])
  const ready = smart || boxes.length > 0
  const go = () => {
    close()
    deriveOp(node, smart ? { type: 'removeSubtitles' } : { type: 'removeSubtitles', boxes }, label('pav.subtitleName', node.data.name), 'video')
  }
  return (
    <div className="cr-tb">
      <IconBtn icon={<IconClose size={14} />} title={t('tb.close')} onClick={close} />
      <Sep />
      {smart ? <span className="cr-vt-label">{t('pav.subtitleSmart')}</span> : (
        <>
          <span className="cr-vt-label">{t('vt.region')}<span className="cr-vt-help" title={t('vt.regionHelp')}>?</span></span>
          <Sep />
          <IconBtn icon={<IconBox />} title={t('vt.selectRegion')} active={drawing} onClick={() => set({ drawing: !drawing })} />
          <IconBtn icon={<IconUndo />} title={t('tb.undo')} onClick={() => boxes.length && set({ boxes: boxes.slice(0, -1), undone: [...undone, boxes[boxes.length - 1]] })} />
          <IconBtn icon={<IconRedo />} title={t('tb.redo')} onClick={() => undone.length && set({ boxes: [...boxes, undone[undone.length - 1]], undone: undone.slice(0, -1) })} />
          <button className="cr-tb-btn" disabled={!boxes.length} onClick={resetMarks}><span>{t('vt.reset')}</span></button>
        </>
      )}
      <button className="cr-vt-go" title={ready ? t('tools.generate') : t('vt.needRegion')} disabled={!ready} onClick={go}><IconArrowUp size={14} /></button>
    </div>
  )
}
