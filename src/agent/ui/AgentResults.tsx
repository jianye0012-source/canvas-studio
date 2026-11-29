import { useRef, useState } from 'react'

import { useBot } from '../bot'
import { chatIds, resultNodes } from '../edited'
import { focusOn } from '../../canvas/focus'
import { t } from '../../platform/i18n'
import { currentOutput, useReel, type ReelNode } from '../../canvas/store'
import { Popover } from '../../ui/Popover'
import { KIND_ICONS, stroke } from '../../ui/icons'
import '../../styles/agent-cards.css'

type Filter = 'all' | 'image' | 'video' | 'audio'
const FILTERS: Filter[] = ['all', 'image', 'video', 'audio']

const IconResults = ({ size = 16 }: { size?: number }) => stroke(size, (
  <>
    <rect x="3" y="3" width="6" height="6" rx="1.2" /><rect x="11" y="3" width="6" height="6" rx="1.2" />
    <rect x="3" y="11" width="6" height="6" rx="1.2" /><rect x="11" y="11" width="6" height="6" rx="1.2" />
  </>
))

function Tile({ n }: { n: ReelNode }) {
  const src = currentOutput(n)!
  const Icon = KIND_ICONS[n.type as 'audio']
  return (
    <button className="cr-result" title={t('director.locate', n.data.name)} onClick={() => focusOn([n.id])}>
      {n.type === 'image' && <img src={src} alt={n.data.name} loading="lazy" />}
      {n.type === 'video' && <video src={src} muted preload="metadata" onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})} onMouseLeave={(e) => e.currentTarget.pause()} />}
      {n.type === 'audio' && <span className="cr-result-audio"><Icon size={22} /></span>}
      <span className="cr-result-name">{n.data.name}{n.data.outputs.length > 1 && <i>×{n.data.outputs.length}</i>}</span>
    </button>
  )
}

export function Results() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const messages = useBot((s) => s.messages)
  const nodes = useReel((s) => s.nodes)
  const all = resultNodes(chatIds(messages), nodes)
  const shown = filter === 'all' ? all : all.filter((n) => n.type === filter)
  return (
    <>
      <button ref={ref} className="cr-agent-icon" title={t('agent.results.title')} disabled={!messages.length} onClick={() => setOpen(!open)}><IconResults /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu cr-results">
        <h4 className="cr-chat-title">{t('agent.results.title')}</h4>
        <div className="cr-plan-picks">
          {FILTERS.map((f) => <button key={f} className={f === filter ? 'is-primary' : ''} onClick={() => setFilter(f)}>{t(`agent.results.${f}`)}</button>)}
        </div>
        {shown.length === 0 ? <div className="cr-side-empty">{t('agent.results.none')}</div> : <div className="cr-results-grid">{shown.map((n) => <Tile key={n.id} n={n} />)}</div>}
      </Popover>
    </>
  )
}
