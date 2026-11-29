import { createPortal } from 'react-dom'

import { useEscape } from '../ui/escape'
import { IconClose } from '../ui/icons'
import { AgentPane } from './AgentPane'
import { ChannelsPane } from './ChannelsPane'
import { DefaultsPane } from './DefaultsPane'
import { GeneralPane } from './GeneralPane'
import { McpPane } from './McpPane'
import { SkillsPane } from './SkillsPane'
import { closeSettings, useSettingsCenter, type SettingsTab } from './open'
import '../styles/settings.css'

const TABS: [SettingsTab, string][] = [
  ['channels', '模型渠道'],
  ['defaults', '默认模型'],
  ['agent', 'Agent'],
  ['skills', 'Skill'],
  ['mcp', 'MCP'],
  ['general', '通用'],
]

/** The settings center, mounted once in App: channels, default models, agent, skills, MCP, general. */
export function SettingsCenter() {
  const { open, tab } = useSettingsCenter()
  useEscape(closeSettings, open)
  if (!open) return null
  return createPortal(
    <div className="cs-mask" onClick={closeSettings}>
      <div className="cs-center" onClick={(e) => e.stopPropagation()}>
        <nav className="cs-nav">
          <div className="cs-brand"><b>画布工作台</b><small>设置</small></div>
          {TABS.map(([id, label]) => (
            <button key={id} className={tab === id ? 'is-active' : ''} onClick={() => useSettingsCenter.setState({ tab: id })}>{label}</button>
          ))}
        </nav>
        <main className="cs-main">
          <button className="cs-close" onClick={closeSettings} aria-label="关闭"><IconClose size={16} /></button>
          {tab === 'channels' && <ChannelsPane />}
          {tab === 'defaults' && <DefaultsPane />}
          {tab === 'agent' && <AgentPane />}
          {tab === 'skills' && <SkillsPane />}
          {tab === 'mcp' && <McpPane />}
          {tab === 'general' && <GeneralPane />}
        </main>
      </div>
    </div>,
    document.body,
  )
}
