import { useState } from 'react'

import { answerAsk, type BotBlock } from '../bot'
import { focusOn } from '../../canvas/focus'
import { t } from '../../platform/i18n'
import { nodeById, useReel } from '../../canvas/store'
import { IconCheck, IconLocate, KIND_ICONS } from '../../ui/icons'
import '../../styles/agent-cards.css'

export const REVIEW_KIND = 'gen_review'
const ALWAYS = 'always'

const idsOf = (b: BotBlock) => (b.options ?? []).map((o) => o.id).filter((id) => id !== ALWAYS)

export function GenReview({ b, onDismiss }: { b: BotBlock; onDismiss: () => void }) {
  const ids = idsOf(b)
  const nodes = useReel((s) => s.nodes)
  const [picked, setPicked] = useState<string[]>(ids)
  const [prompts, setPrompts] = useState<Record<string, string>>(() => Object.fromEntries(ids.map((id) => [id, nodeById(id)?.data.prompt ?? ''])))
  const [auto, setAuto] = useState(false)
  const toggle = (id: string) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id])
  const submit = (approved: string[]) => {
    const edited = approved.filter((id) => {
      const node = nodeById(id)
      return node && prompts[id].trim() && prompts[id] !== (node.data.prompt ?? '')
    })
    for (const id of edited) useReel.getState().patch(id, { prompt: prompts[id] })
    const selected = auto && approved.length ? [...approved, ALWAYS] : approved
    void answerAsk(b.ask_id!, { selected, other_text: edited.length ? JSON.stringify({ edited }) : '' }).catch(onDismiss)
  }
  return (
    <div className="cr-pask cr-review">
      <div className="cr-pask-q">{t('agent.review.title', ids.length)}</div>
      <div className="cr-review-list">
        {ids.map((id) => {
          const node = nodes.find((n) => n.id === id)
          const Icon = KIND_ICONS[node?.type ?? 'image'] ?? KIND_ICONS.image
          const on = picked.includes(id)
          return (
            <div key={id} className={`cr-review-row${on ? '' : ' is-off'}`}>
              <header>
                <button className="cr-pask-box-btn" aria-pressed={on} title={t(on ? 'agent.review.reject' : 'agent.review.approve')} onClick={() => toggle(id)}>
                  <span className="cr-pask-box">{on && <IconCheck size={10} />}</span>
                </button>
                <Icon size={14} /><b>{node?.data.name ?? id}</b>
                <span className="cr-gen-fill" />
                {node && <button className="cr-review-locate" title={t('director.locate', node.data.name)} onClick={() => focusOn([id])}><IconLocate /></button>}
              </header>
              {node ? (
                <textarea value={prompts[id]} disabled={!on} rows={2} aria-label={t('agent.review.prompt', node.data.name)} onChange={(e) => setPrompts({ ...prompts, [id]: e.target.value })} />
              ) : <small>{t('director.nodeDeleted')}</small>}
            </div>
          )
        })}
      </div>
      <footer>
        <label className="cr-pask-auto"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{t('director.approval.always')}</label>
        <span className="cr-gen-fill" />
        <button onClick={() => submit([])}>{t('agent.review.rejectAll')}</button>
        {picked.length < ids.length && <button disabled={!picked.length} onClick={() => submit(ids.filter((id) => picked.includes(id)))}>{t('agent.review.runPicked', picked.length)}</button>}
        <button className="is-primary" onClick={() => submit(ids)}>{t('agent.review.runAll')}</button>
      </footer>
    </div>
  )
}

export function ReviewRecord({ b }: { b: BotBlock }) {
  const ids = idsOf(b)
  const ran = (b.selected ?? []).filter((id) => id !== ALWAYS)
  if (b.status === 'pending') return <div className="cr-pask-row is-live">{t('agent.review.waiting')}</div>
  const text = b.status === 'answered' ? t('agent.review.done', ran.length, ids.length) : t('agent.review.closed')
  return <div className="cr-pask-row">{text}</div>
}
