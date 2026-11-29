import { useEffect, useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { IconChevron } from '../../ui/icons'
import '../../styles/agent-cards.css'

export function Thinking({ text, live }: { text: string; live: boolean }) {
  const [open, setOpen] = useState<boolean | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const shown = open ?? live
  useEffect(() => { if (live && shown) body.current?.scrollTo({ top: body.current.scrollHeight }) }, [text, live, shown])
  if (!text.trim()) return null
  return (
    <div className={`cr-think${live ? ' is-live' : ''}`}>
      <button className="cr-think-head" aria-expanded={shown} onClick={() => setOpen(!shown)}>
        <span className={live ? 'cr-pask-row is-live' : ''}>{t(live ? 'agent.think.live' : 'agent.think.done')}</span>
        <span className={`cr-plan-chevron${shown ? ' is-open' : ''}`}><IconChevron /></span>
      </button>
      {shown && <div ref={body} className="cr-think-body">{text.trim()}</div>}
    </div>
  )
}
