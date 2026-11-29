import { useState } from 'react'

import { errorText, toolLabel, toolName, useBot, type BotBlock, type BotMessage } from '../bot'
import { focusOn } from '../../canvas/focus'
import { t } from '../../platform/i18n'
import { useReel } from '../../canvas/store'
import { AskRecord } from './AgentAsk'
import { PlanCard, SearchCard, StepExtra, stepLabel } from './AgentCards'
import { HandoffNotice, SourceChip } from './AgentHandoff'
import { PromptCard } from './AgentPrompts'
import { Thinking } from './AgentThinking'
import { CanvasCard, CutCard } from './AgentToolCards'
import { IconCheck, IconChevron, IconCopy, IconLocate, KIND_ICONS } from '../../ui/icons'
import { IconDoc } from './directorIcons'
import { Feedback } from './AgentFeedback'
import { editedIds } from '../edited'
import { SkillText } from '../../skills/ui/SkillDraft'
import { nodeChips } from './NodeChip'
import { SkillTag } from '../../skills/ui/SkillPicker'
import '../../styles/agent.css'

const HIDDEN = new Set(['ToolSearch', 'TodoWrite', 'TodoRead', 'ExitPlanMode'])
const CARDS = new Set(['plan', 'suggest_prompts', 'assemble_cut'])
const isCard = (b: BotBlock) => CARDS.has(toolName(b.name)) || (toolName(b.name) === 'canvases' && b.input?.action === 'open')
const SHOWN = new Set(['text', 'thinking', 'tool_use', 'ask', 'notice', 'handoff'])
const MIN_DURATION_MS = 100

export const textOf = (m: BotMessage) => m.blocks.filter((b) => b.type === 'text' && !b.interim).map((b) => b.text ?? '').join('').trim()

function summary(b: BotBlock): string {
  const input = b.input ?? {}
  if (toolName(b.name) === 'apply_tool' && input.tool) return toolLabel(String(input.tool))
  return String(input.url ?? input.section ?? input.name ?? input.title ?? input.prompt ?? input.text ?? input.tool ?? input.action ?? '').slice(0, 60)
}

function Step({ use, result }: { use: BotBlock; result?: BotBlock }) {
  const [open, setOpen] = useState(false)
  const failed = result?.status === 'error'
  const state = !result ? t('bot.running') : failed ? t('bot.failed') : (result.duration_ms ?? 0) >= MIN_DURATION_MS ? `${(result.duration_ms! / 1000).toFixed(1)}s` : ''
  return (
    <div className={`cr-step${failed ? ' is-error' : ''}`}>
      <button onClick={() => setOpen(!open)}>
        {result ? <span className="cr-step-dot" /> : <span className="cr-spinner cr-spinner-xs" />}
        <b>{stepLabel(use,!result ? 'run' : failed ? 'fail' : 'done')}</b>
        <span className="cr-step-arg">{summary(use)}</span>
        {state && <span className="cr-step-state">{state}</span>}
      </button>
      <StepExtra use={use} result={result} />
      {open && (
        <div className="cr-step-io">
          <pre>{JSON.stringify(use.input ?? {}, null, 2)}</pre>
          {result?.text && <pre>{result.text}</pre>}
        </div>
      )}
    </div>
  )
}

type ToolStep = { use: BotBlock; result?: BotBlock }
/** A step group holds tool steps and the agent's interim notes written between them. */
type Entry = ToolStep | { note: string }
type Item = { block: BotBlock; index: number } | { steps: Entry[]; index: number }
const isNote = (e: Entry): e is { note: string } => 'note' in e

function StepGroup({ steps }: { steps: Entry[] }) {
  const [open, setOpen] = useState(false)
  const tools = steps.filter((s): s is ToolStep => !isNote(s))
  if (tools.length === 1 && steps.length === 1) return <Step use={tools[0].use} result={tools[0].result} />
  const counts = new Map<string, number>()
  for (const s of tools) {
    const label = stepLabel(s.use, !s.result ? 'run' : s.result.status === 'error' ? 'fail' : 'done')
    counts.set(label, (counts.get(label) ?? 0) + 1)
  }
  const running = tools.some((s) => !s.result)
  return (
    <div className="cr-step">
      <button onClick={() => setOpen(!open)}>
        {running ? <span className="cr-spinner cr-spinner-xs" /> : <span className="cr-step-dot" />}
        <b className="cr-step-sum">{tools.length ? [...counts].map(([label, n]) => (n > 1 ? `${label} ×${n}` : label)).join('，') : t('bot.notes')}</b>
        <span className={`cr-plan-chevron${open ? ' is-open' : ''}`}><IconChevron /></span>
      </button>
      {open && (
        <div className="cr-step-group">
          {steps.map((s, i) => (isNote(s) ? <div key={i} className="cr-step-note">{s.note}</div> : <Step key={i} use={s.use} result={s.result} />))}
        </div>
      )}
    </div>
  )
}

export function items(m: BotMessage, results: Map<string | undefined, BotBlock>): Item[] {
  const out: Item[] = []
  let notes: Entry[] = []
  const flush = (index: number) => {
    if (notes.length) out.push({ steps: notes, index })
    notes = []
  }
  m.blocks.forEach((b, index) => {
    if (b.type === 'text' && b.interim) {
      if (b.text?.trim()) notes.push({ note: b.text.trim() })
      return
    }
    const plain = b.type === 'tool_use' && b.name !== 'WebSearch' && !isCard(b) && !HIDDEN.has(b.name ?? '')
    if (!plain) {
      if (!SHOWN.has(b.type) || (b.type === 'tool_use' && HIDDEN.has(b.name ?? ''))) return
      flush(index)
      return void out.push({ block: b, index })
    }
    const result = b.id ? results.get(b.id) : undefined
    const last = out.at(-1)
    if (result && last && 'steps' in last && last.steps.every((s) => isNote(s) || s.result)) last.steps.push(...notes, { use: b, result })
    else out.push({ steps: [...notes, { use: b, result }], index })
    notes = []
  })
  flush(m.blocks.length)
  return out
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false)
  const copy = () => void navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1200) })
  return <button title={t('director.copy')} onClick={copy}>{done ? <IconCheck /> : <IconCopy size={14} />}</button>
}

const KIND_BY_PREFIX: Record<string, keyof typeof KIND_ICONS> = { t: 'text', i: 'image', v: 'video', a: 'audio', s: 'script', g: 'group' }

function Edited({ ids }: { ids: string[] }) {
  const nodes = useReel((s) => s.nodes)
  if (!ids.length) return null
  const live = ids.filter((id) => nodes.some((n) => n.id === id))
  return (
    <div className="cr-edited">
      <b>{t(ids.length === 1 ? 'director.editedOne' : 'director.edited', ids.length)}</b>
      {ids.map((id) => {
        const n = nodes.find((x) => x.id === id)
        const Icon = KIND_ICONS[n?.type ?? KIND_BY_PREFIX[id[0]] ?? 'image']
        if (!n) return <button key={id} className="is-deleted" disabled><Icon size={14} /><span>{t('director.nodeDeleted')}</span></button>
        return (
          <button key={id} title={t('director.locate', n.data.name)} onClick={() => focusOn([id])}>
            <Icon size={14} /><span>{n.data.name}</span><IconLocate />
          </button>
        )
      })}
      {live.length > 1 && <button className="cr-edited-all" onClick={() => focusOn(live)}>{t('director.locateAll')}</button>}
    </div>
  )
}

export function Assistant({ m }: { m: BotMessage }) {
  const results = new Map(m.blocks.filter((b) => b.type === 'tool_result' && b.id).map((b) => [b.id, b]))
  const live = m.status === 'streaming'
  const stopping = useBot((s) => s.stopping === m.chat_id)
  const waiting = live && m.blocks.some((b) => b.type === 'ask' && b.status === 'pending')
  const working = m.blocks.some((b) => b.type === 'tool_use' && !HIDDEN.has(b.name ?? '') && !(b.id && results.has(b.id)))
  const lastPlan = m.blocks.map((b) => b.type === 'tool_use' && toolName(b.name) === 'plan').lastIndexOf(true)
  const planWaiting = m.blocks.some((b) => b.type === 'ask' && b.kind === 'plan' && b.status === 'pending')
  return (
    <div className="cr-msg-bot">
      {items(m, results).map((item) => {
        if ('steps' in item) return <StepGroup key={`s${item.index}`} steps={item.steps} />
        const { block: b, index: i } = item
        if (b.type === 'text') return <SkillText key={i} text={b.text ?? ''} rich={nodeChips} />
        if (b.type === 'thinking') return <Thinking key={i} text={b.text ?? ''} live={live && i === m.blocks.length - 1} />
        if (b.type === 'tool_use' && b.name === 'WebSearch') return <SearchCard key={i} use={b} result={b.id ? results.get(b.id) : undefined} />
        if (b.type === 'tool_use' && toolName(b.name) === 'assemble_cut') return <CutCard key={i} result={b.id ? results.get(b.id) : undefined} />
        if (b.type === 'tool_use' && toolName(b.name) === 'canvases') return <CanvasCard key={i} result={b.id ? results.get(b.id) : undefined} />
        if (b.type === 'tool_use' && toolName(b.name) === 'suggest_prompts') return <PromptCard key={i} m={m} use={b} result={b.id ? results.get(b.id) : undefined} />
        if (b.type === 'tool_use') return i === lastPlan ? <PlanCard key={i} use={b} waiting={planWaiting} /> : null
        if (b.type === 'ask') return <AskRecord key={b.ask_id ?? i} b={b} />
        if (b.type === 'notice') return <div key={i} className="cr-notice">{errorText(b.code, b.params, b.text ?? '')}</div>
        return <HandoffNotice key={i} b={b} />
      })}
      {live && !waiting && m.blocks.at(-1)?.type !== 'thinking' && (
        <div className="cr-thinking"><span className="cr-spinner cr-spinner-sm" />{stopping ? t('agent.stopping') : working ? t('bot.working') : t('pask.thinking')}</div>
      )}
      {m.status === 'error' && <div className="cr-notice">{t('pask.interrupted')}</div>}
      {m.status === 'stopped' && <div className="cr-msg-stopped">{t('bot.stopped')}</div>}
      {!live && <Edited ids={editedIds(m)} />}
      {!live && (
        <div className="cr-msg-actions">
          <CopyButton text={textOf(m)} />
          <Feedback m={m} />
        </div>
      )}
    </div>
  )
}

export function User({ m }: { m: BotMessage }) {
  const media = m.blocks.filter((b) => b.type === 'image' || b.type === 'video')
  const files = m.blocks.filter((b) => b.type === 'audio' || b.type === 'pdf')
  const skill = m.blocks.find((b) => b.type === 'skill')
  const setter = m.blocks.find((b) => b.type === 'setter')
  const source = m.blocks.find((b) => b.type === 'source')
  const text = textOf(m)
  return (
    <div className="cr-msg-user">
      {source && <SourceChip b={source} />}
      {media.length > 0 && <div className="cr-msg-media">{media.map((b) => (b.type === 'video' ? <video key={b.url} src={b.url} muted /> : <img key={b.url} src={b.url} />))}</div>}
      {files.length > 0 && (
        <div className="cr-msg-files">
          {files.map((b) => (b.type === 'audio'
            ? <audio key={b.url} src={b.url} controls title={b.name} />
            : <a key={b.url} href={b.url} target="_blank" rel="noreferrer" title={b.name}><IconDoc size={14} /><span>{b.name}</span></a>))}
        </div>
      )}
      {skill && <SkillTag id={skill.id!} name={skill.name!} />}
      {setter && <span className="cr-chip cr-setter-chip"><IconDoc size={14} />{setter.text}</span>}
      {text && <div className="cr-bubble">{text}</div>}
      {text && (
        <div className="cr-msg-actions">
          <small className="cr-msg-time">{new Date(m.created_at * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</small>
          <CopyButton text={text} />
        </div>
      )}
    </div>
  )
}
