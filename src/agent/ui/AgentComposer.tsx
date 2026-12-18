import { useRef, useState, type DragEvent } from 'react'

import { defaultProvider, sendMessage, stopTurn, useBot } from '../bot'
import { uploadFile } from '../../platform/gateway/api'
import { attach, blankSetting, buildRequest, detach, options, setterSummary, useAgentMode, type Attached } from '../modes'
import { t } from '../../platform/i18n'
import { loadSubjects, useLibrary, type Subject } from '../../library/library'
import { endRef, REF_MIME, SUBJECT_MIME } from '../../canvas/refDrag'
import { useSkills } from '../../skills/skills'
import { currentOutput, useReel, type ReelNode } from '../../canvas/store'
import { ContextMeter } from './AgentContext'
import { AgentPicker, ModePicker, RunModePicker } from './AgentPickers'
import { VoiceInput } from './AgentVoice'
import { activeRole } from './DirectorRoles'
import { kindOfFile } from '../../ui/files'
import { IconArrowUp, IconClose, IconFilm, IconPlus, IconStop, IconUpload, KIND_ICONS } from '../../ui/icons'
import { IconDoc, IconPalette } from './directorIcons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { ScriptPresetChip } from '../../script/ui/ScriptPresetChip'
import { SkillButton, SkillChip, SlashPanel, useSkillList, type SkillTab } from '../../skills/ui/SkillPicker'

const DOC_MAX = 30000
const MENTION_MAX = 12
const FILE_MAX = 20 * 1024 * 1024

export function nodeItem(n: ReelNode): Attached {
  const src = currentOutput(n)
  const media = (n.type === 'image' || n.type === 'video') && src
  return { id: n.id, name: n.data.name, type: n.type, kind: media ? (n.type as 'image' | 'video') : 'node', src: media ? src : undefined }
}

const subjectItem = (s: Subject): Attached => ({ id: '', name: s.name, kind: s.video ? 'video' : 'image', src: s.video ?? s.image })

function Thumb({ a }: { a: Attached }) {
  if (a.kind === 'image') return <img className="cr-chip-img" src={a.src} />
  if (a.kind === 'file' || a.kind === 'pdf') return <IconDoc size={14} />
  const Icon = KIND_ICONS[(a.type ?? a.kind) as keyof typeof KIND_ICONS] ?? IconFilm
  return <Icon size={14} />
}

async function upload(files: File[]) {
  for (const f of files) {
    const kind = /\.(pdf|docx)$/i.test(f.name) ? 'pdf' : kindOfFile(f.type)
    const doc = /\.(txt|md|markdown)$/i.test(f.name)
    if (f.size > FILE_MAX) toast(t('pask.tooLarge', f.name), true)
    else if (doc) attach({ id: '', name: f.name, kind: 'file', text: (await f.text()).slice(0, DOC_MAX) })
    else if (kind) await uploadFile(f, f.name).then((src) => attach({ id: '', name: f.name, kind, src }), () => toast(t(`attach.failed.${kind}`), true))
    else toast(t('pask.unsupported'), true)
  }
}

export function pickLocal() {
  const input = document.createElement('input')
  input.type = 'file'
  input.multiple = true
  input.accept = 'image/*,video/*,audio/*,.pdf,.docx,.txt,.md,.markdown'
  input.onchange = () => void upload([...(input.files ?? [])])
  input.click()
}

function AttachMenu() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState<'menu' | 'library' | null>(null)
  const subjects = useLibrary((s) => s.subjects)
  const nodes = useReel((s) => s.nodes).filter((n) => (n.type === 'image' || n.type === 'video') && currentOutput(n))
  const library = () => { setOpen('library'); void loadSubjects() }
  return (
    <>
      <button ref={ref} className="cr-gen-icon" title={t('director.attach')} onClick={() => setOpen(open ? null : 'menu')}><IconPlus size={18} /></button>
      <Popover anchor={ref.current} open={open === 'menu'} onClose={() => setOpen(null)} className="cr-zoom-menu cr-attach-menu">
        <button onClick={() => { setOpen(null); pickLocal() }}><span><IconUpload size={16} />{t('director.localUpload')}</span></button>
        <button onClick={library}><span><IconPalette size={16} />{t('director.fromLibrary')}</span></button>
      </Popover>
      <Popover anchor={ref.current} open={open === 'library'} onClose={() => setOpen(null)} className="cr-library-pick">
        <h4>{t('director.subjects')}</h4>
        {subjects.length === 0 && <div className="cr-side-empty">{t('director.noSubjects')}</div>}
        <div className="cr-library-grid">
          {subjects.map((s) => <button key={s.id} title={s.name} onClick={() => attach(subjectItem(s))}><img src={s.image} /><span>{s.name}</span></button>)}
        </div>
        <h4>{t('director.canvasMedia')}</h4>
        {nodes.length === 0 && <div className="cr-side-empty">{t('director.noCanvasMedia')}</div>}
        <div className="cr-library-grid">
          {nodes.map((n) => (
            <button key={n.id} title={n.data.name} onClick={() => attach(nodeItem(n))}>
              {n.type === 'video' ? <video src={currentOutput(n)!} muted /> : <img src={currentOutput(n)!} />}<span>{n.data.name}</span>
            </button>
          ))}
        </div>
      </Popover>
    </>
  )
}

function useMentionItems(query: string | null): Attached[] {
  const nodes = useReel((s) => s.nodes)
  const subjects = useLibrary((s) => s.subjects)
  if (query === null) return []
  const q = query.toLowerCase()
  return [
    ...nodes.filter((n) => n.type !== 'group' && n.data.name.toLowerCase().includes(q)).map(nodeItem),
    ...subjects.filter((s) => s.name.toLowerCase().includes(q)).map(subjectItem),
  ].slice(0, MENTION_MAX)
}

function SettingChip() {
  const { mode, setter, adapt } = useAgentMode()
  if (mode === 'original') {
    return (
      <span className="cr-chip cr-setter-chip" onClick={() => useAgentMode.setState({ setterOpen: setter ?? blankSetting() })}>
        <IconDoc size={14} />{setter ? `${t('director.setterPrefix')}${setterSummary(setter)}` : t('director.setter')}
        {setter && <span className="cr-chip-x" onClick={(e) => { e.stopPropagation(); useAgentMode.setState({ setter: null }) }}><IconClose size={10} /></span>}
      </span>
    )
  }
  if (mode !== 'adapt') return null
  return <AdaptChip value={adapt} />
}

function AdaptChip({ value }: { value: { direction: number; episodes: number } | null }) {
  const ref = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false)
  const draft = value ?? { direction: 0, episodes: 8 }
  const set = (patch: Partial<typeof draft>) => useAgentMode.setState({ adapt: { ...draft, ...patch } })
  return (
    <>
      <span ref={ref} className="cr-chip cr-setter-chip" onClick={() => setOpen(!open)}>
        <IconDoc size={14} />{value ? `${t('director.adaptPrefix')}${options('directions')[value.direction]} · ${t('director.episodes', value.episodes)}` : t('director.adapt')}
        {value && <span className="cr-chip-x" onClick={(e) => { e.stopPropagation(); useAgentMode.setState({ adapt: null }) }}><IconClose size={10} /></span>}
      </span>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-settings cr-adapt-pop">
        <section>
          <h4>{t('director.adaptDirection')}</h4>
          <div className="cr-opt-row">
            {options('directions').map((d, i) => <button key={d} className={value?.direction === i ? 'is-active' : ''} onClick={() => set({ direction: i })}>{d}</button>)}
          </div>
        </section>
        <section>
          <h4>{t('director.episodeCount')}</h4>
          <div className="cr-episodes">
            <input type="range" min={1} max={100} value={draft.episodes} onChange={(e) => set({ episodes: Number(e.target.value) })} />
            <span>{t('director.episodes', draft.episodes)}</span>
          </div>
        </section>
      </Popover>
    </>
  )
}

export function Composer() {
  const { draft, chats, chatId, stopping, providers, newProvider } = useBot()
  const { mode, setter, attached, preset } = useAgentMode()
  const skill = useSkills((s) => s.picked)
  const busy = !!chats.find((c) => c.id === chatId)?.busy
  const halting = !!chatId && stopping === chatId
  const [dismissed, setDismissed] = useState<string[]>([])
  const selected = useReel((s) => s.nodes).filter((n) => n.selected && n.type !== 'group' && !dismissed.includes(n.id)).map(nodeItem)
  const providerId = chats.find((c) => c.id === chatId)?.provider ?? (newProvider || defaultProvider())
  const takesMedia = providers.find((p) => p.id === providerId)?.attachments !== false
  const area = useRef<HTMLTextAreaElement>(null)
  const [mention, setMention] = useState<{ start: number; query: string } | null>(null)
  const [slash, setSlash] = useState<{ start: number; query: string } | null>(null)
  const [error, setError] = useState('')
  const [active, setActive] = useState(0)
  const [slashTab, setSlashTab] = useState<SkillTab>('general')
  const mentioned = useRef<Attached[]>([])
  const chips = [...selected, ...attached.filter((a) => !selected.some((s) => s.id && s.id === a.id))]
  const ready = !!draft.trim() || chips.length > 0
  const track = (value: string, caret: number) => {
    const head = value.slice(0, caret)
    const at = /(^|\s)@([^\s@]*)$/.exec(head)
    setMention(at ? { start: caret - at[2].length - 1, query: at[2] } : null)
    const cmd = /(^|\s)\/(\S*)$/.exec(head)
    setSlash(cmd ? { start: caret - cmd[2].length - 1, query: cmd[2] } : null)
    setActive(0)
    const gone = mentioned.current.filter((a) => !value.includes(`@${a.name}`))
    mentioned.current = mentioned.current.filter((a) => !gone.includes(a))
    for (const a of useAgentMode.getState().attached) if (gone.some((g) => g.id === a.id && g.src === a.src && g.name === a.name)) detach(a)
  }
  const items = useMentionItems(mention?.query ?? null)
  const skills = useSkillList(slashTab, slash?.query ?? '')
  const shown = items.length || (slash ? skills.length : 0)
  const pickSkill = (ref: string) => {
    if (!slash) return
    setSlash(null)
    useSkills.setState({ picked: ref })
    useBot.setState({ draft: draft.slice(0, slash.start) + draft.slice(slash.start + 1 + slash.query.length) })
    setTimeout(() => { area.current?.focus(); area.current?.setSelectionRange(slash.start, slash.start) })
  }
  const pick = (a: Attached) => {
    if (!mention) return
    setMention(null)
    const end = mention.start + 1 + mention.query.length
    const insert = `@${a.name} `
    useBot.setState({ draft: draft.slice(0, mention.start) + insert + draft.slice(end) })
    attach(a)
    mentioned.current.push(a)
    const caret = mention.start + insert.length
    setTimeout(() => { area.current?.focus(); area.current?.setSelectionRange(caret, caret) })
  }
  const dropped = (e: DragEvent) => {
    const node = useReel.getState().nodes.find((n) => n.id === e.dataTransfer.getData(REF_MIME))
    const subject = useLibrary.getState().subjects.find((s) => s.id === e.dataTransfer.getData(SUBJECT_MIME))
    if (!node && !subject) return
    e.preventDefault()
    e.stopPropagation()
    endRef()
    attach(node ? nodeItem(node) : subjectItem(subject!))
  }
  const submit = () => {
    if (!ready) return
    const isMedia = (a: Attached) => a.kind === 'image' || a.kind === 'video'
    // an agent that cannot take pictures still learns which nodes were selected, as node references
    const auto = takesMedia ? selected : selected.map((a) => (isMedia(a) ? { ...a, kind: 'node' as const, src: undefined } : a))
    if (!takesMedia && selected.some(isMedia)) toast(t('director.autoRefDropped', providers.find((p) => p.id === providerId)?.label ?? providerId))
    const { refs, context } = buildRequest(auto)
    setDismissed([])
    const tag = mode === 'original' && setter ? `${t('director.setterPrefix')}${setterSummary(setter)}` : ''
    useBot.setState({ draft: '' })
    useAgentMode.setState({ attached: [] })
    mentioned.current = []
    useSkills.setState({ picked: null })
    setError('')
    sendMessage(draft.trim(), refs, context, skill ?? (mode === 'directing' ? activeRole()?.ref ?? null : null), tag).catch((e) => setError(e instanceof Error ? e.message : String(e)))
  }
  return (
    <div
      className="cr-composer"
      onDragOver={(e) => { if (e.dataTransfer.types.includes(REF_MIME) || e.dataTransfer.types.includes(SUBJECT_MIME)) { e.preventDefault(); e.stopPropagation() } }}
      onDrop={dropped}
    >
      <div className="cr-gen-refs">
        <SettingChip />
        {(mode === 'original' || mode === 'adapt') && <ScriptPresetChip value={preset} onChange={(p) => useAgentMode.setState({ preset: p ?? null })} />}
        <SkillChip />
        {chips.map((a, i) => {
          const auto = selected.includes(a)
          return (
            <span key={`${a.id}-${a.name}-${i}`} className={`cr-chip${auto ? ' is-auto' : ''}`} title={auto ? t('director.fromSelectionHint', a.name) : a.name}>
              {auto && <small className="cr-chip-src">{t('director.fromSelection')}</small>}
              <Thumb a={a} /><span className="cr-chip-name">{a.name}</span>
              {auto
                ? <span className="cr-chip-x" title={t('director.fromSelectionRemove')} onClick={() => setDismissed([...dismissed, a.id])}><IconClose size={10} /></span>
                : attached.includes(a) && <span className="cr-chip-x" onClick={() => detach(a)}><IconClose size={10} /></span>}
            </span>
          )
        })}
      </div>
      <textarea
        ref={area}
        className="cr-gen-prompt"
        value={draft}
        placeholder={skill ? t('skills.placeholder') : t(`director.placeholder.${mode}`)}
        onChange={(e) => { useBot.setState({ draft: e.target.value }); track(e.target.value, e.target.selectionStart) }}
        onPaste={(e) => { const files = [...e.clipboardData.files]; if (files.length) { e.preventDefault(); void upload(files) } }}
        onKeyDown={(e) => {
          if (e.key === 'Escape' && (mention || slash)) { setMention(null); setSlash(null) }
          else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && shown) { e.preventDefault(); setActive((active + (e.key === 'ArrowDown' ? 1 : shown - 1)) % shown) }
          else if (e.key === 'Enter' && items.length) { e.preventDefault(); pick(items[Math.min(active, items.length - 1)]) }
          else if (e.key === 'Enter' && slash) { e.preventDefault(); if (skills.length) pickSkill(skills[Math.min(active, skills.length - 1)].ref) }
          else if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit() }
        }}
      />
      <Popover anchor={area.current} open={items.length > 0} onClose={() => setMention(null)} className="cr-zoom-menu cr-mention">
        {items.map((a, i) => (
          <button key={`${a.id}-${a.name}-${i}`} className={i === active ? 'is-active' : ''} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(a)}>
            <Thumb a={a} /><span>{a.name}</span>{!a.id && <small>{t('director.subject')}</small>}
          </button>
        ))}
      </Popover>
      <SlashPanel
        anchor={area.current}
        query={items.length ? null : slash?.query ?? null}
        tab={slashTab}
        onTab={(tab) => { setSlashTab(tab); setActive(0) }}
        active={active}
        onPick={pickSkill}
        onClose={() => setSlash(null)}
      />
      {error && <div className="cr-notice is-error">{error}</div>}
      <div className="cr-gen-bar">
        <AttachMenu />
        <ModePicker />
        <AgentPicker />
        {mode !== 'directing' && <><SkillButton /><RunModePicker /></>}
        <span className="cr-gen-fill" />
        <ContextMeter />
        <VoiceInput onError={setError} />
        {busy && !draft.trim() && !attached.length
          ? (
            <button className="cr-gen-go is-running" title={t(halting ? 'agent.stopping' : 'gen.stop')} disabled={halting} onClick={() => void stopTurn()}>
              {halting ? <span className="cr-spinner cr-spinner-xs" /> : <IconStop />}
            </button>
          )
          : <button className="cr-gen-go" disabled={!ready} onClick={submit}><IconArrowUp /></button>}
      </div>
    </div>
  )
}
