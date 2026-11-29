import { useState } from 'react'

import { breakdown, type Dimension } from '../breakdown'
import { t } from '../../../platform/i18n'
import type { ReelNode } from '../../../canvas/store'
import { useTool } from '../../mode'
import { Go, Panel } from '../../ui/Panel'

const DIMS: Dimension[] = ['storyboard', 'camera', 'music']

export function BreakdownPanel({ node, src }: { node: ReelNode; src: string }) {
  const close = useTool((s) => s.close)
  const [dims, setDims] = useState<Dimension[]>(DIMS)
  const [stage, setStage] = useState<'detect' | 'frames' | 'analyse' | null>(null)
  const [error, setError] = useState('')
  const toggle = (d: Dimension) => setDims(dims.includes(d) ? dims.filter((x) => x !== d) : [...dims, d])
  const go = () => {
    setError('')
    breakdown(node, src, dims, setStage).then(close, (e) => { setStage(null); setError(e instanceof Error ? e.message : String(e)) })
  }
  return (
    <Panel title={t('breakdown.title')} className="cr-tp-video">
      <h4>{t('breakdown.dims')}</h4>
      <div className="cr-tp-chips">
        {DIMS.map((d) => <button key={d} className={dims.includes(d) ? 'is-active' : ''} disabled={!!stage} onClick={() => toggle(d)}>{t(`breakdown.dim.${d}`)}</button>)}
      </div>
      {stage && <div className="cr-tp-note"><span className="cr-spinner cr-spinner-sm" />{t(`breakdown.stage.${stage}`)}</div>}
      {error && <div className="cr-tp-note is-error">{error}</div>}
      <Go label={t('breakdown.start')} disabled={!!stage || !dims.length} onClick={go} />
    </Panel>
  )
}