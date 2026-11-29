import { useEffect } from 'react'

import { refreshBot, saveSettings, useBot } from '../agent/bot'
import { openAgentSettings } from '../ui/agentSettings'

const KEY = 'bot-model-canvas-agent'

/** Agent: the chat model of the built-in agent, and its switches. */
export function AgentPane() {
  const { settings, providers } = useBot()
  useEffect(() => { void refreshBot() }, [])
  const agent = providers.find((p) => p.id === 'canvas-agent')
  const groups = [...new Set((agent?.model_options ?? []).map((o) => o.group))]
  const set = (patch: Record<string, string | boolean>) => void saveSettings(patch).then(refreshBot)
  return (
    <div className="cs-pane">
      <div className="cs-pane-head"><div><h2>Agent</h2><p>画布右侧的聊天面板。内置 Agent 用你渠道里的文字模型，通过画布工具帮你建节点、写剧本、生成和剪辑。需要支持工具调用（function calling）的模型；能看图的模型还可以检查生成结果。</p></div></div>
      <div className="cs-form">
        <label><span>Agent 使用的模型</span>
          <select value={String(settings[KEY] ?? '')} onChange={(e) => set({ [KEY]: e.target.value })}>
            <option value="">默认（“默认模型”里的 Agent 或文字模型）</option>
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {(agent?.model_options ?? []).filter((o) => o.group === g).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {agent && !agent.available && <div className="cs-note is-error">{agent.detail}</div>}
        <label className="cs-check"><input type="checkbox" checked={!!settings['enable-bot']} onChange={(e) => set({ 'enable-bot': e.target.checked })} />启用聊天面板里的 Agent</label>
        <label className="cs-check"><input type="checkbox" checked={!!settings['bot-web-search']} onChange={(e) => set({ 'bot-web-search': e.target.checked })} />允许联网搜索（Gemini、阿里云百炼等支持的渠道）</label>
        <div className="cs-row"><button className="cs-btn" onClick={openAgentSettings}>更多：协作方式、自主程度、通知…</button></div>
      </div>
    </div>
  )
}
