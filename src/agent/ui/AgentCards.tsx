import { useEffect, useState } from 'react'
import { create } from 'zustand'

import { toolLabel, toolName, useBot, type BotBlock } from '../bot'
import { api } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { useReel } from '../../canvas/store'
import { IconFile } from './AgentIcons'
import { PlanTable } from './AgentPlanTable'
import { IconCheck, IconChevron, IconClose, IconSearch } from '../../ui/icons'
import '../../styles/agent.css'

export type StepState = 'run' | 'done' | 'fail'

export function stepLabel(use: BotBlock, state: StepState) {
  const key = `agent.tool.${toolName(use.name)}.${state}`
  const label = t(key, Array.isArray(use.input?.agents) ? use.input!.agents.length : 0)
  const tool = toolName(use.name) === 'apply_tool' && use.input?.tool ? String(use.input.tool) : ''
  return label === key ? t(`pask.tool.${state}`, toolLabel(tool || use.name)) : label
}

interface SubAgent { name: string; status: string; reply: string; error?: string }

function SubAgents({ use, result }: { use: BotBlock; result?: BotBlock }) {
  const tasks: { name?: string; task: string }[] = Array.isArray(use.input?.agents) ? use.input!.agents : []
  let done: SubAgent[] = []
  try { done = JSON.parse(result?.text ?? '').agents ?? [] } catch { }
  return (
    <div className="cr-subagents">
      {tasks.map((task, i) => {
        const out = done[i]
        return (
          <div key={i} className={out && out.status !== 'done' ? 'is-error' : ''}>
            <span className="cr-plan-mark">{!result ? <span className="cr-spinner cr-spinner-xs" /> : out?.status === 'done' ? <IconCheck size={12} /> : <i />}</span>
            <b>{task.name || out?.name || t('agent.sub.name', i + 1)}</b>
            <span title={out?.reply || out?.error || task.task}>{out?.reply || out?.error || task.task}</span>
          </div>
        )
      })}
    </div>
  )
}

const useViewer = create<{ path: string | null }>(() => ({ path: null }))

const openFile = (path: string) => useViewer.setState({ path })

function FileChip({ path }: { path: string }) {
  return (
    <button className="cr-file-chip" title={t('agent.file.open', path)} onClick={() => openFile(path)}>
      <IconFile /><span>{path}</span>
    </button>
  )
}

export function StepExtra({ use, result }: { use: BotBlock; result?: BotBlock }) {
  const name = toolName(use.name)
  if ((name === 'read_file' || name === 'write_file') && use.input?.path && result?.status !== 'error') return <FileChip path={String(use.input.path)} />
  if (name === 'run_subagents') return <SubAgents use={use} result={result} />
  return null
}

interface Source { title: string; url: string }

function sourcesOf(text = ''): Source[] {
  const links = /Links: (\[[\s\S]*?\])\n/.exec(`${text}\n`)
  if (links) {
    try { return (JSON.parse(links[1]) as Source[]).filter((s) => s?.url) } catch { }
  }
  return [...new Set(text.match(/https?:\/\/[^\s)"'\]]+/g) ?? [])].map((url) => ({ title: url, url }))
}

const domainOf = (url: string) => { try { return new URL(url).hostname } catch { return url } }

export function SearchCard({ use, result }: { use: BotBlock; result?: BotBlock }) {
  const [open, setOpen] = useState(true)
  const query = String(use.input?.query ?? '')
  const sources = sourcesOf(result?.text)
  const failed = result?.status === 'error'
  const label = t(!result ? 'agent.search.run' : failed ? 'agent.search.fail' : 'agent.search.done', query)
  return (
    <div className={`cr-search${failed ? ' is-error' : ''}`}>
      <button className="cr-search-head" onClick={() => setOpen(!open)}>
        {result ? <IconSearch size={14} /> : <span className="cr-spinner cr-spinner-xs" />}<span>{label}</span>
        {sources.length > 0 && <span className={`cr-plan-chevron${open ? ' is-open' : ''}`}><IconChevron /></span>}
      </button>
      {open && sources.length > 0 && (
        <div className="cr-search-refs">
          <small>{t('agent.search.refs')}</small>
          {sources.map((s, i) => (
            <a key={`${s.url}-${i}`} href={s.url} target="_blank" rel="noopener noreferrer" title={s.url}>
              <b>{s.title || domainOf(s.url)}</b><span>{domainOf(s.url)}</span>
            </a>
          ))}
        </div>
      )}
    </div>
  )
}

interface PlanStep { title: string; detail?: string; status?: string; nodes?: string[] }

function StepMark({ status }: { status?: string }) {
  if (status === 'done') return <span className="cr-plan-mark is-done"><IconCheck size={12} /></span>
  if (status === 'running') return <span className="cr-plan-mark"><span className="cr-spinner cr-spinner-xs" /></span>
  return <span className="cr-plan-mark"><i /></span>
}

const stepsOf = (use: BotBlock): PlanStep[] => (Array.isArray(use.input?.steps) ? use.input!.steps.filter((s: PlanStep) => s?.title) : [])

export function PlanCard({ use, waiting }: { use: BotBlock; waiting: boolean }) {
  const [open, setOpen] = useState(true)
  const steps = stepsOf(use)
  const done = steps.filter((s) => s.status === 'done').length
  const status = steps.some((s) => s.status === 'running') ? 'running' : steps.length && done === steps.length ? 'done' : ''
  const title = String(use.input?.title || t('agent.plan.title'))
  return (
    <div className="cr-plan">
      <button className="cr-plan-head" title={t('pask.planTip', title)} onClick={() => setOpen(!open)}>
        <StepMark status={status} />
        <b className={status === 'running' ? 'is-running' : ''}>{waiting ? t('agent.plan.waiting') : t('agent.plan.label')}</b>
        {steps.length > 0 && <small>{done}/{steps.length}</small>}
        <span className={`cr-plan-chevron${open ? ' is-open' : ''}`}><IconChevron /></span>
      </button>
      {open && (
        <ol>
          {steps.map((s, i) => (
            <li key={i} className={s.status === 'skipped' || s.status === 'done' ? 'is-skipped' : ''}>
              <div><StepMark status={s.status} /><span>{s.title}</span></div>
              {s.detail && <p>{s.detail}</p>}
            </li>
          ))}
        </ol>
      )}
      {open && <PlanTable steps={steps} />}
    </div>
  )
}

export function PlanBar() {
  const [open, setOpen] = useState(false)
  const { messages, chats, chatId } = useBot()
  const busy = !!chats.find((c) => c.id === chatId)?.busy
  const use = messages.flatMap((m) => m.blocks).filter((b) => b.type === 'tool_use' && toolName(b.name) === 'plan').at(-1)
  const steps = use ? stepsOf(use) : []
  const done = steps.filter((s) => s.status === 'done' || s.status === 'skipped').length
  if (!steps.length || done === steps.length) return null
  const running = steps.find((s) => s.status === 'running')
  const last = messages.filter((m) => m.role === 'assistant').at(-1)
  // after the turn: stopped by the user, or ended (its steps may never have been ticked off); waiting only while an ask is open
  const asking = !!last?.blocks.some((b) => b.type === 'ask' && b.status === 'pending')
  const idle = asking ? t('agent.plan.waiting') : last?.status === 'stopped' || last?.status === 'aborted' ? t('bot.stopped') : t('agent.plan.ended')
  return (
    <div className="cr-plan cr-plan-bar">
      <button className="cr-plan-head" onClick={() => setOpen(!open)}>
        <StepMark status={running && busy ? 'running' : ''} />
        <b>{busy && !asking ? running?.title ?? String(use!.input?.title || t('agent.plan.title')) : busy ? t('agent.plan.waiting') : idle}</b>
        <small>{done}/{steps.length}</small>
        <span className={`cr-plan-chevron${open ? ' is-open' : ''}`}><IconChevron /></span>
      </button>
      {open && (
        <ol>
          {steps.map((s, i) => (
            <li key={i} className={s.status === 'skipped' || s.status === 'done' ? 'is-skipped' : ''}>
              <div><StepMark status={s.status} /><span>{s.title}</span></div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

export function PlanAsk({ onAnswer }: { onAnswer: (selected: string[], other: string) => void }) {
  const [note, setNote] = useState('')
  return (
    <div className="cr-plan-ask">
      <input className="cr-side-search" value={note} placeholder={t('agent.plan.feedback')} onChange={(e) => setNote(e.target.value)} />
      <div>
        <button disabled={!note.trim()} onClick={() => onAnswer([], note.trim())}>{t('agent.plan.revise')}</button>
        <button className="cr-nt-apply" onClick={() => onAnswer(['run'], '')}>{t('agent.plan.run')}</button>
      </div>
    </div>
  )
}

export function FileViewer() {
  const path = useViewer((s) => s.path)
  const [text, setText] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [picked, setPicked] = useState('')
  useEffect(() => {
    setText(null)
    setError('')
    if (!path) return
    const q = new URLSearchParams({ project: useReel.getState().id, path })
    void api(`/comfyreel/bot/workspace?${q}`).then(async (res) => {
      const body = await res.json().catch(() => ({}))
      if (res.ok) setText(body.text)
      else setError(res.status === 404 ? t('agent.file.missing') : body.error ?? String(res.status))
    })
  }, [path])
  if (!path) return null
  const close = () => useViewer.setState({ path: null })
  const add = () => {
    const quote = (picked || text || '').trim().split('\n').map((l) => `> ${l}`).join('\n')
    const draft = useBot.getState().draft
    useBot.setState({ draft: `${draft}${draft ? '\n' : ''}${t('agent.file.snippet', path)}\n${quote}\n` })
    close()
  }
  return (
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-dialog cr-file-view" onClick={(e) => e.stopPropagation()}>
        <header><b><IconFile size={16} />{path}</b><button onClick={close}><IconClose size={16} /></button></header>
        {error ? <div className="cr-side-empty">{error}</div> : (
          <pre onMouseUp={() => setPicked(getSelection()?.toString() ?? '')}>{text ?? t('agent.file.loading')}</pre>
        )}
        <footer>
          <span className="cr-gen-fill" />
          <button className="cr-nt-apply" disabled={!text} onClick={add}>{t(picked ? 'agent.file.addPicked' : 'agent.file.add')}</button>
        </footer>
      </div>
    </div>
  )
}
