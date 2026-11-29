import { useEffect, useRef } from 'react'

import { t } from '../../platform/i18n'
import { cancelVersion } from '../jobs'
import { openingOf, removeVersion, selectVersion, stripOf, useOpening, type OpeningVersion } from '../store'
import { useReel } from '../../canvas/store'
import { ask } from '../../ui/ask'
import { IconClose, IconPlay } from '../../ui/icons'

const statusOf = (v: OpeningVersion) => v.status === 'loading' ? t(v.kind === 'video' ? 'op.generatingMotion' : 'op.designing') : v.status === 'failed' ? v.error || t('op.generateFailed') : undefined

async function drop(v: OpeningVersion) {
  if (v.status === 'loading') {
    if (await ask({ title: t('op.cancelTitle'), message: t('op.cancelMessage'), confirm: t('op.cancelConfirm'), danger: true })) await cancelVersion(v)
    return
  }
  if (v.status === 'failed' || await ask({ title: t('op.versionDeleteTitle'), message: t('op.versionDeleteMessage'), confirm: t('home.delete'), danger: true })) removeVersion(v.id)
}

export function Versions() {
  const nodeId = useOpening((s) => s.nodeId!)
  const selected = useOpening((s) => s.selected)
  const off = useOpening((s) => s.tool !== 'select')
  const versions = stripOf(useReel(() => openingOf(nodeId).versions))
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.scrollLeft = ref.current.scrollWidth
  }, [versions.length])
  return (
    <div ref={ref} className={`cr-op-versions${off ? ' is-off' : ''}`}>
      {versions.map((v) => {
        const src = v.status ? v.base : v.url
        return (
          <div key={v.id} className="cr-op-version">
            <button className={`${v.id === selected ? 'is-selected' : ''}${v.status ? ` is-${v.status}` : ''}`} title={statusOf(v)} onClick={() => selectVersion(v.id)}>
              {src && (v.kind === 'video' && !v.status ? <video src={`${src}#t=0.1`} muted preload="metadata" /> : <img src={src} alt="" draggable={false} />)}
              {v.status === 'loading' && <span className="cr-op-version-spin"><span className="cr-spinner cr-spinner-sm" /></span>}
              {v.kind === 'video' && !v.status && <span className="cr-op-version-play"><IconPlay size={14} /></span>}
            </button>
            <button className="cr-op-version-del" aria-label={t('home.delete')} onClick={() => void drop(v)}><IconClose size={10} /></button>
          </div>
        )
      })}
    </div>
  )
}
