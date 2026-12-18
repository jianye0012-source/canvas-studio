import { useEscape } from '../../ui/escape'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { providerDetail, refreshBot, saveSettings, useBot, type BotSettings } from '../bot'
import { keepEdits } from '../draft'
import { notifySupported, setPrefs, usePrefs, type Autonomy } from '../prefs'
import { t } from '../../platform/i18n'
import { closeAgentSettings, useAgentSettings } from '../../ui/agentSettings'
import { IconClose } from '../../ui/icons'
import { PrefSwitch } from '../../ui/PrefSwitch'
import '../../styles/agent.css'

const SWITCHES = ['enable-mcp', 'enable-bot', 'bot-web-search', 'bot-external-runs']
const FIELDS: string[] = []
const AUTONOMY: Autonomy[] = ['low', 'balanced', 'high']

export async function enableNotify(on: boolean) {
  if (on && Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') return setPrefs({ notifyTip: false })
  setPrefs({ notify: on, notifyTip: false })
}

/** Global Agent settings dialog, mounted once in App; open it with openAgentSettings(). */
export function BotSettingsDialog() {
  const settingsOpen = useAgentSettings((s) => s.open)
  const { settings, providers } = useBot()
  const prefs = usePrefs()
  const [draft, setDraft] = useState<BotSettings>({})
  const [error, setError] = useState('')
  const edited = useRef(new Set<string>())
  useEffect(() => {
    if (!settingsOpen) return
    edited.current = new Set()
    void refreshBot()
  }, [settingsOpen])
  useEffect(() => setDraft((d) => keepEdits(settings, d, edited.current)), [settings])
  const edit = (key: string, value: string | boolean) => {
    edited.current.add(key)
    setDraft((d) => ({ ...d, [key]: value }))
  }
  useEscape(closeAgentSettings, settingsOpen)
  if (!settingsOpen) return null
  const close = closeAgentSettings
  const picked = edited.current.has('bot-provider')
  const saved = () => { if (picked) useBot.setState({ newProvider: '' }) }
  const save = () => void saveSettings(draft).then(saved).then(refreshBot).then(close).catch((e) => setError(e instanceof Error ? e.message : String(e)))
  const chosen = String(draft['bot-provider'] ?? '')
  const current = providers.find((p) => p.id === chosen && p.available)?.id ?? providers.find((p) => p.available)?.id
  const provider = providers.find((p) => p.id === current)
  const models = provider?.model_options ?? provider?.models.map((m) => ({ value: m, label: m, group: '' })) ?? []
  const modelKey = `bot-model-${current}`
  const denied = notifySupported() && Notification.permission === 'denied'
  return createPortal(
    <div className="cr-dialog-mask" onClick={close}>
      <div className="cr-dialog cr-bot-settings" onClick={(e) => e.stopPropagation()}>
        <header><b>{t('director.settingsTitle')}</b><button onClick={close}><IconClose size={16} /></button></header>
        <div className="cr-form">
          <h4>{t('director.collab')}</h4>
          <PrefSwitch title={t('director.autoRun')} desc={t('director.autoRunDesc')} checked={prefs.runMode === 'auto'} onChange={(on) => setPrefs({ runMode: on ? 'auto' : 'ask' })} />
          <h4>{t('agent.autonomy.title')}</h4>
          <small className="cr-autonomy-desc">{t('agent.autonomy.desc')}</small>
          <div className="cr-autonomy" role="radiogroup" aria-label={t('agent.autonomy.select')}>
            {AUTONOMY.map((level) => (
              <button key={level} role="radio" aria-checked={prefs.autonomy === level} className={prefs.autonomy === level ? 'is-active' : ''} onClick={() => setPrefs({ autonomy: level })}>
                <b>{t(`agent.autonomy.${level}`)}</b><small>{t(`agent.autonomy.${level}Desc`)}</small>
              </button>
            ))}
          </div>
          <h4>{t('director.notifications')}</h4>
          <PrefSwitch
            title={t('director.browserNotify')}
            desc={!notifySupported() ? t('director.notifyUnsupported') : denied ? t('director.notifyDenied') : prefs.notify ? t('director.notifyOn') : t('director.notifyAsk')}
            checked={prefs.notify}
            disabled={!notifySupported() || denied}
            onChange={(on) => void enableNotify(on)}
          />
          <PrefSwitch title={t('director.sound')} desc={t('director.soundDesc')} checked={prefs.sound} onChange={(on) => setPrefs({ sound: on })} />
          <h4>{t('bot.agents')}</h4>
          {SWITCHES.map((key) => (
            <label key={key} className="cr-check"><input type="checkbox" checked={!!draft[key]} onChange={(e) => edit(key, e.target.checked)} />{t(`bot.setting.${key}`)}</label>
          ))}
          <h4>{t('bot.defaultAgent')}</h4>
          <small className="cr-autonomy-desc">{t('bot.defaultAgentDesc')}</small>
          {providers.map((p) => (
            <label key={p.id} className={`cr-form-row cr-default-agent${p.available ? '' : ' is-disabled'}`}>
              <input type="radio" name="cr-default-agent" checked={p.id === current} disabled={!p.available} onChange={() => edit('bot-provider', p.id)} />
              <span>{p.label}</span>
              <small title={providerDetail(p)}>{p.available ? p.version || t('bot.available') : providerDetail(p) || t('bot.unavailable')}</small>
            </label>
          ))}
          {models.length > 0 && (
            <label className="cr-form-field">
              <span>{t('director.model')}</span>
              <select className="cr-side-search" value={String(draft[modelKey] ?? '')} onChange={(e) => edit(modelKey, e.target.value)}>
                <option value="">{t('bot.defaultModel')}</option>
                {models.map((m) => <option key={m.value} value={m.value}>{m.group ? `${m.label} · ${m.group}` : m.label}</option>)}
              </select>
            </label>
          )}
          {FIELDS.map((key) => (
            <label key={key} className="cr-form-field">
              <span>{t(`bot.setting.${key}`)}</span>
              <input className="cr-side-search" value={String(draft[key] ?? '')} onChange={(e) => edit(key, e.target.value)} />
            </label>
          ))}
          {error && <div className="cr-notice is-error">{error}</div>}
          <button className="cr-nt-apply" onClick={save}>{t('bot.save')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
