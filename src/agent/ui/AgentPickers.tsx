import { useRef, useState } from 'react'

import { defaultProvider, loadProviders, openChat, providerDetail, saveSettings, updateChat, useBot } from '../bot'
import { useAgentMode, type Mode } from '../modes'
import { setPrefs } from '../prefs'
import { t } from '../../platform/i18n'
import { IconCheck, IconChevron, IconChevronRight, IconHand, IconSpark } from '../../ui/icons'
import { IconAuto } from './directorIcons'
import { Popover } from '../../ui/Popover'
import { openAgentSettings } from '../../ui/agentSettings'

export function AgentPicker() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const { providers, settings, chats, chatId, messages, newProvider } = useBot()
  const chat = chats.find((c) => c.id === chatId) ?? null
  const providerId = chat?.provider ?? (newProvider || defaultProvider())
  const provider = providers.find((p) => p.id === providerId)
  const modelKey = `bot-model-${providerId}`
  const model = String(settings[modelKey] ?? '')
  const options = provider?.model_options ?? provider?.models.map((m) => ({ value: m, label: m, group: '' })) ?? []
  const pick = (id: string) => {
    if (id === providerId) return setOpen(false)
    useBot.setState({ newProvider: id })
    void saveSettings({ 'bot-provider': id })
    if (chat && messages.length) void openChat(null)
  }
  const label = options.find((o) => o.value === model)?.label
  return (
    <>
      <button ref={ref} className={`cr-gen-pick cr-agent-picked${open ? ' is-open' : ''}`} onClick={() => { setOpen(!open); void loadProviders() }}>
        <span>{label ?? provider?.label ?? t('bot.pickAgent')}</span><IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-model-menu cr-agent-pick">
        <h4>{t('director.agent')}</h4>
        {providers.map((p) => (
          <button key={p.id} disabled={!p.available} className={`cr-model-item${p.id === providerId ? ' is-active' : ''}`} onClick={() => pick(p.id)}>
            <span className="cr-model-icon"><IconSpark /></span>
            <span className="cr-model-text"><b>{p.label}</b><small>{p.available ? p.version || t('bot.available') : providerDetail(p) || t('bot.unavailable')}</small></span>
          </button>
        ))}
        {options.length > 0 && (
          <>
            <h4>{t('director.model')}</h4>
            {[{ value: '', label: t('bot.defaultModel'), group: '' }, ...options].map((o) => (
              <button key={o.value} className={`cr-agent-model-row${o.value === model ? ' is-active' : ''}`} onClick={() => void saveSettings({ [modelKey]: o.value })}>
                <span>{o.label}</span>{o.group && <small>{o.group}</small>}{o.value === model && <IconCheck />}
              </button>
            ))}
          </>
        )}
        <button className="cr-agent-pick-settings" onClick={() => { setOpen(false); openAgentSettings() }}>{t('bot.settings')}</button>
      </Popover>
    </>
  )
}

export function RunModePicker() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const { chats, chatId, newRunMode } = useBot()
  const chat = chats.find((c) => c.id === chatId)
  const mode = chat?.run_mode ?? newRunMode
  const pick = (run_mode: 'auto' | 'ask') => {
    setOpen(false)
    setPrefs({ runMode: run_mode })
    if (chat) void updateChat(chat.id, { run_mode })
    else useBot.setState({ newRunMode: run_mode })
  }
  const row = (value: 'auto' | 'ask', Icon: typeof IconHand) => (
    <button className={`cr-model-item${mode === value ? ' is-active' : ''}`} onClick={() => pick(value)}>
      <span className="cr-model-icon"><Icon size={16} /></span>
      <span className="cr-model-text"><b>{t(`director.run.${value}`)}</b><small>{t(`director.run.${value}Desc`)}</small></span>
      {mode === value && <IconCheck />}
    </button>
  )
  return (
    <>
      <button ref={ref} className={`cr-gen-icon${open ? ' is-open' : ''}`} title={t(`director.run.${mode}`)} onClick={() => setOpen(!open)}>
        {mode === 'ask' ? <IconHand size={16} /> : <IconAuto />}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-model-menu cr-run-pick">
        {row('ask', IconHand)}
        {row('auto', IconAuto)}
      </Popover>
    </>
  )
}

const SCRIPT_MODES: Mode[] = ['original', 'adapt']

export function ModePicker() {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const mode = useAgentMode((s) => s.mode)
  const pick = (value: Mode) => { useAgentMode.setState({ mode: value }); setOpen(false) }
  const item = (value: Mode) => (
    <button key={value} className={mode === value ? 'is-active' : ''} onClick={() => pick(value)}>
      <span className="cr-mode-check">{mode === value && <IconCheck />}</span><span>{t(`director.mode.${value}`)}</span>
    </button>
  )
  const scripting = SCRIPT_MODES.includes(mode)
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}>{t(`director.modeBar.${mode}`)}<IconChevron /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-zoom-menu cr-mode-menu">
        {item('omni')}
        <div className="cr-mode-group">
          <button className={scripting ? 'is-active' : ''}>
            <span className="cr-mode-check">{scripting && <IconCheck />}</span><span>{t('director.mode.script')}</span><IconChevronRight />
          </button>
          <div className="cr-mode-sub">{SCRIPT_MODES.map(item)}</div>
        </div>
        {item('directing')}
      </Popover>
    </>
  )
}
