import { Fragment, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { VIDEO_RATIOS } from '../../generation/models'
import { scriptRatio } from '../script'
import { useReel, type NodeOf } from '../../canvas/store'
import { IconClose } from '../../ui/icons'
import { AssetView } from './AssetView'
import { Ring } from './Ring'
import { ShotTable } from './ShotTable'
import { stages, updateScript } from '../stages'
import { overlayOpen } from '../overlays'


export function Editor({ node, onClose }: { node: NodeOf<'script'>; onClose: () => void }) {
  const nodes = useReel((s) => s.nodes)
  const root = useRef<HTMLDivElement>(null)
  const script = node.data.script!
  const stage = script.stage ?? 0
  const list = stages(script, node.id, nodes)
  const go = (i: number) => updateScript(node.id, (s) => ({ ...s, stage: i }))

  useEffect(() => root.current?.focus(), [])

  const close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !overlayOpen()) close.current() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [])

  return createPortal(
    <div ref={root} tabIndex={-1} className="cr-sc-editor" onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation() }} onPaste={(e) => e.stopPropagation()}>
      <header className="cr-sc-head">
        <div className="cr-sc-steps">
          {list.map((s, i) => (
            <Fragment key={s.title}>
              {i > 0 && <span className="cr-sc-line" />}
              <button className={i === stage ? 'is-current' : ''} onClick={() => go(i)}>
                <Ring n={i + 1} stage={s} />
                <span><b>{s.title}</b><small>{s.hint}</small></span>
              </button>
            </Fragment>
          ))}
        </div>
        <label className="cr-sc-ratio" title={t('shots.ratioTip')}>
          {t('shots.ratio')}
          <select value={scriptRatio(script)} onChange={(e) => updateScript(node.id, (s) => ({ ...s, ratio: e.target.value }))}>
            {VIDEO_RATIOS.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
        <span className="cr-sc-batch">{t('shots.batchHint', list.filter((s) => s.done).length)}</span>
        <button className="cr-sc-close" title={t('shots.close')} onClick={onClose}><IconClose size={16} /></button>
      </header>
      {stage === 1 ? <AssetView node={node} onNext={() => go(2)} onClose={onClose} /> : <ShotTable node={node} stage={stage} onNext={() => go(1)} />}
    </div>,
    document.body,
  )
}
