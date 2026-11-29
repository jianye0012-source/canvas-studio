import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { loadHistory, useHistory } from '../../library/library'
import '../../styles/d3import.css'

const day = (ms: number) => (ms ? new Date(ms).toLocaleDateString() : t('d3i.earlier'))

export function HistoryGrid({ picked, onPick }: { picked: string; onPick: (url: string) => void }) {
  const entries = useHistory((s) => s.entries).filter((e) => e.kind === 'image')
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading')
  const load = () => {
    setState('loading')
    loadHistory().then(() => setState('ready'), () => setState('error'))
  }
  useEffect(load, [])
  if (picked) {
    return (
      <div className="cr-d3i-preview">
        <img src={picked} alt="" draggable={false} />
        <button className="cr-d3i-change" onClick={() => onPick('')}>{t('d3i.changeImage')}</button>
      </div>
    )
  }
  if (state === 'loading' && !entries.length) return <div className="cr-d3i-empty"><span className="cr-spinner cr-spinner-sm" />{t('d3i.historyLoading')}</div>
  if (state === 'error') return <div className="cr-d3i-empty">{t('d3i.historyFailed')}<button className="cr-d3i-small" onClick={load}>{t('d3i.reload')}</button></div>
  if (!entries.length) return <div className="cr-d3i-empty">{t('d3i.noHistory')}</div>
  const days = [...new Set(entries.map((e) => day(e.created)))]
  return (
    <div className="cr-d3i-history">
      {days.map((d) => (
        <div key={d}>
          <h4>{d}</h4>
          <div className="cr-d3i-grid">
            {entries.filter((e) => day(e.created) === d).map((e) => <button key={e.src} onClick={() => onPick(e.src)}><img src={e.src} alt={e.name} loading="lazy" draggable={false} /></button>)}
          </div>
        </div>
      ))}
    </div>
  )
}
