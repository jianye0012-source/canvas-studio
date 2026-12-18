import { useState } from 'react'
import { create } from 'zustand'

import { answerAsk, useBot, type AskAnswer, type AskOption, type BotBlock } from '../bot'
import { t } from '../../platform/i18n'
import { approvalDetail } from '../toolText'
import { PlanAsk } from './AgentCards'
import { EPISODE_KIND, EpisodeCard, EpisodeRecord } from './AgentEpisode'
import { GenReview, REVIEW_KIND, ReviewRecord } from './AgentReview'
import { IconCheck, IconChevron, IconChevronRight } from '../../ui/icons'
import '../../styles/agent.css'

const OTHER_MAX = 300

interface Choice { options: AskOption[]; max_selections: number; allow_other: boolean }

const useDismissed = create<string[]>(() => [])

const approvalOf = (b: BotBlock) => b.kind === 'run_approval' && !!b.action

function optionLabel(b: BotBlock, o: AskOption) {
  if (approvalOf(b)) return t(`director.approval.${o.id}`)
  if (b.kind === 'plan') return t(o.id === 'run' ? 'agent.plan.run' : 'director.approval.cancel')
  return o.label
}

const titleOf = (b: BotBlock) => (approvalOf(b) ? t(`director.approval.${b.action}`) : b.prompt ?? '')

const choiceOf = (b: BotBlock): Choice => ({ options: b.options ?? [], max_selections: b.max_selections ?? 1, allow_other: !!b.allow_other })

const initial = (q: Choice): AskAnswer => ({ selected: q.max_selections > 1 || !q.options.length ? [] : [q.options[0].id], other_text: '' })

const filled = (a: AskAnswer) => a.selected.length > 0 || !!a.other_text.trim()

const trimmed = (a: AskAnswer): AskAnswer => ({ selected: a.selected, other_text: a.other_text.trim() })

export function usePendingAsk(): BotBlock | null {
  const messages = useBot((s) => s.messages)
  const dismissed = useDismissed()
  const asks = messages.flatMap((m) => (m.status === 'streaming' ? m.blocks.filter((b) => b.type === 'ask' && b.status === 'pending') : []))
  return asks.filter((b) => !dismissed.includes(b.ask_id!)).at(-1) ?? null
}

const dismiss = (b: BotBlock) => useDismissed.setState((s) => [...s, b.ask_id!], true)

const reply = (b: BotBlock, answer: Parameters<typeof answerAsk>[1]) => void answerAsk(b.ask_id!, answer).catch(() => dismiss(b))

function Approval({ b }: { b: BotBlock }) {
  const [auto, setAuto] = useState(false)
  const [detail, setDetail] = useState(false)
  const send = (id: string) => reply(b, { selected: [id], other_text: '' })
  return (
    <div className="cr-pask">
      <div className="cr-pask-q">{titleOf(b)}</div>
      {b.detail && <button className="cr-pask-link" onClick={() => setDetail(!detail)}>{t('director.approval.view')}</button>}
      {detail && <div className="cr-pask-detail">{approvalDetail(b.detail!)}</div>}
      <footer>
        <label className="cr-pask-auto"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} />{t('director.approval.always')}</label>
        <span className="cr-gen-fill" />
        <button onClick={() => send('cancel')}>{t('director.approval.cancel')}</button>
        <button className="is-primary" onClick={() => send(auto ? 'always' : 'run')}>{t('director.approval.run')}</button>
      </footer>
    </div>
  )
}

function Choices({ q, value, onChange, label, onPicked }: { q: Choice; value: AskAnswer; onChange: (a: AskAnswer) => void; label: (o: AskOption) => string; onPicked?: () => void }) {
  const multi = q.max_selections > 1
  const toggle = (id: string) => {
    if (!multi) { onChange({ selected: [id], other_text: '' }); onPicked?.(); return }
    const { selected } = value
    onChange({ ...value, selected: selected.includes(id) ? selected.filter((x) => x !== id) : selected.length < q.max_selections ? [...selected, id] : selected })
  }
  return (
    <div className="cr-pask-options">
      {q.options.map((o, i) => (
        <button key={o.id} title={o.description} className={value.selected.includes(o.id) ? 'is-active' : ''} onClick={() => toggle(o.id)}>
          {multi ? <span className="cr-pask-box">{value.selected.includes(o.id) && <IconCheck size={10} />}</span> : <span className="cr-pask-num">{i + 1}</span>}
          <span>{label(o)}</span>
        </button>
      ))}
      {q.allow_other && (
        <input
          className="cr-pask-other"
          value={value.other_text}
          maxLength={OTHER_MAX}
          placeholder={t(q.options.length ? 'pask.otherPlaceholder' : 'pask.inputPlaceholder')}
          onChange={(e) => onChange({ selected: !multi && e.target.value ? [] : value.selected, other_text: e.target.value })}
        />
      )}
    </div>
  )
}

function Question({ b }: { b: BotBlock }) {
  const q = choiceOf(b)
  const [value, setValue] = useState(() => initial(q))
  const ready = value.selected.length >= (b.min_selections ?? 1) || (q.allow_other && !!value.other_text.trim())
  const submit = () => { if (ready) reply(b, trimmed(value)) }
  return (
    <div className="cr-pask" onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); submit() } }}>
      <div className="cr-pask-q">{titleOf(b)}</div>
      <Choices q={q} value={value} onChange={setValue} label={(o) => optionLabel(b, o)} />
      <footer>
        <span className="cr-gen-fill" />
        <button onClick={() => dismiss(b)}>{t('pask.ignore')}</button>
        <button className="is-primary" disabled={!ready} onClick={submit}>{t('bot.submit')}</button>
      </footer>
    </div>
  )
}

function Form({ b }: { b: BotBlock }) {
  const questions = b.questions!
  const [page, setPage] = useState(0)
  const [answers, setAnswers] = useState(() => Object.fromEntries(questions.map((q) => [q.id, initial(q)])))
  const q = questions[page]
  const last = page === questions.length - 1
  const blocked = (q.required && !filled(answers[q.id])) || (last && questions.some((x) => x.required && !filled(answers[x.id])))
  const next = () => {
    if (blocked) return
    if (!last) return setPage(page + 1)
    reply(b, { answers: Object.fromEntries(questions.map((x) => [x.id, trimmed(answers[x.id])])) })
  }
  return (
    <div className="cr-pask" onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); next() } }}>
      <div className="cr-pask-head">
        <div className="cr-pask-q">{q.prompt}{q.required && <span className="cr-pask-req">{t('pask.required')}</span>}</div>
        {questions.length > 1 && (
          <div className="cr-pask-pager">
            <button className="is-prev" title={t('pask.prev')} disabled={page === 0} onClick={() => setPage(page - 1)}><IconChevronRight size={14} /></button>
            <span>{page + 1}/{questions.length}</span>
            <button title={t('pask.next')} disabled={last} onClick={() => setPage(page + 1)}><IconChevronRight size={14} /></button>
          </div>
        )}
      </div>
      <Choices key={q.id} q={q} value={answers[q.id]} onChange={(a) => setAnswers({ ...answers, [q.id]: a })} label={(o) => o.label} onPicked={() => { if (!last) setPage(page + 1) }} />
      <footer>
        <span className="cr-gen-fill" />
        <button onClick={() => dismiss(b)}>{t('pask.ignore')}</button>
        <button className="is-primary" disabled={blocked} onClick={next}>{t(last ? 'bot.submit' : 'pask.continue')}</button>
      </footer>
    </div>
  )
}

export function AskCard({ b }: { b: BotBlock }) {
  if (b.kind === REVIEW_KIND) return <GenReview key={b.ask_id} b={b} onDismiss={() => dismiss(b)} />
  if (b.kind === EPISODE_KIND) return <EpisodeCard key={b.ask_id} b={b} onDismiss={() => dismiss(b)} />
  if (approvalOf(b)) return <Approval key={b.ask_id} b={b} />
  if (b.kind === 'plan') {
    return (
      <div className="cr-pask">
        <div className="cr-pask-q">{titleOf(b)}</div>
        <PlanAsk onAnswer={(selected, other) => reply(b, { selected, other_text: other })} />
        <footer><span className="cr-gen-fill" /><button onClick={() => dismiss(b)}>{t('pask.ignore')}</button></footer>
      </div>
    )
  }
  if (b.questions) return <Form key={b.ask_id} b={b} />
  return <Question key={b.ask_id} b={b} />
}

function RecordItem({ b, title, q, a }: { b: BotBlock; title: string; q: Choice; a?: AskAnswer }) {
  const labels = (a?.selected ?? []).map((id) => { const o = q.options.find((x) => x.id === id); return o ? optionLabel(b, o) : id })
  const answer = [...labels, a?.other_text].filter(Boolean).join(' · ')
  return (
    <>
      <b>{title}</b>
      {b.status === 'answered'
        ? <p>{answer || t(q.options.length ? 'pask.none' : 'pask.notFilled')}</p>
        : (
          <ol>
            {q.options.map((o, i) => <li key={o.id}>{String.fromCharCode(65 + i)}. {optionLabel(b, o)}</li>)}
            {q.allow_other && <li>{String.fromCharCode(65 + q.options.length)}. {t('pask.other')}</li>}
          </ol>
        )}
    </>
  )
}

export function AskRecord({ b }: { b: BotBlock }) {
  const [open, setOpen] = useState(false)
  if (b.kind === REVIEW_KIND) return <ReviewRecord b={b} />
  if (b.kind === EPISODE_KIND) return <EpisodeRecord b={b} />
  if (b.status === 'pending') return <div className="cr-pask-row is-live">{t('pask.asking')}</div>
  return (
    <div className="cr-pask-record">
      <button className="cr-pask-row" onClick={() => setOpen(!open)}>
        <span>{t(b.status === 'answered' ? 'pask.asked' : 'pask.ask')}</span>
        <span className={`cr-plan-chevron${open ? ' is-open' : ''}`}><IconChevron /></span>
      </button>
      {open && (
        <div className="cr-pask-body">
          {b.questions
            ? b.questions.map((q) => <RecordItem key={q.id} b={b} title={q.prompt} q={q} a={b.answers?.[q.id]} />)
            : <RecordItem b={b} title={titleOf(b)} q={choiceOf(b)} a={{ selected: b.selected ?? [], other_text: b.other_text ?? '' }} />}
        </div>
      )}
    </div>
  )
}
