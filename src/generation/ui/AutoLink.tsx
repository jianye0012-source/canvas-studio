import { useRef } from 'react'

import { setAutoLink, useAutoLink, type Hit } from '../autoLink'
import { t } from '../../platform/i18n'
import type { ReelNode } from '../../canvas/store'
import { stroke } from '../../ui/icons'
import { usePanIntoView } from '../../ui/panIntoView'
import { GenParams, SeedParam } from './GenParams'
import '../../styles/generation.css'

export function AutoLinkTip({ hits, caret }: { hits: Hit[]; caret: number }) {
  if (!hits.length) return null
  const near = hits.filter((h) => h.start < caret).pop() ?? hits[0]
  return (
    <div className="cr-autolink-tip">
      <span><kbd>Tab</kbd>{t('autolink.one', near.name)}</span>
      {hits.length > 1 && <span><kbd>Shift Tab</kbd>{t('autolink.all', hits.length)}</span>}
    </div>
  )
}

export const IconSliders = ({ size = 16 }: { size?: number }) => stroke(size, <><path d="M3 6h7M14 6h3M3 14h3M10 14h7" /><circle cx="12" cy="6" r="2" /><circle cx="8" cy="14" r="2" /></>)

export function AdvancedSettings({ node }: { node: ReelNode }) {
  const on = useAutoLink((s) => s.on)
  const ref = useRef<HTMLDivElement>(null)
  usePanIntoView(ref, true)
  return (
    <div ref={ref} className="cr-gen-adv">
      <h4>{t('autolink.advanced')}</h4>
      {node.type === 'image' && <GenParams node={node} />}
      {node.type === 'video' && <SeedParam node={node} />}
      <div className="cr-gen-adv-row">
        <span>{t('autolink.label')}<i title={t('autolink.tip')}>?</i></span>
        <label className="cr-lens-switch"><input type="checkbox" checked={on} onChange={(e) => setAutoLink(e.target.checked)} /><span /></label>
      </div>
    </div>
  )
}
