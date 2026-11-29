import { t } from '../platform/i18n'
import { agentFix, openAgentSettings, useAgentSettings } from './agentSettings'
import { IconSliders } from './icons'

/** Home sidebar entry that opens Agent settings. */
export function AgentSettingsNav() {
  const open = useAgentSettings((s) => s.open)
  return (
    <button className={`cr-home-nav cr-home-agentset${open ? ' is-active' : ''}`} onClick={openAgentSettings}>
      <IconSliders size={18} />{t('bot.settings')}
    </button>
  )
}

/** Inline error text; adds an "open Agent settings" link when the agent is the cause. */
export function ErrorNotice({ error, className, prefix = '' }: { error: string | Error; className?: string; prefix?: string }) {
  const fix = agentFix(error)
  return (
    <span className={className}>
      {prefix}{typeof error === 'string' ? error : error.message}
      {fix && <button className="cr-agentset-link" onClick={fix.run}>{fix.label}</button>}
    </span>
  )
}
