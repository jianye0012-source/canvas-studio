import { useEffect, useState } from 'react'

import { ask } from '../ui/ask'
import { saveSettings, useBot } from '../agent/bot'
import { deleteMcp, listMcp, saveMcp, testMcp, type McpSelf, type McpServer } from './api'

interface Draft { id?: string; name: string; transport: McpServer['transport']; command: string; args: string; cwd: string; url: string; env: string; headers: string; enabled: boolean }

const blank = (): Draft => ({ name: '', transport: 'stdio', command: '', args: '', cwd: '', url: '', env: '', headers: '', enabled: true })
const pairs = (text: string, sep: string) => Object.fromEntries(text.split('\n').map((l) => [l.slice(0, l.indexOf(sep)).trim(), l.slice(l.indexOf(sep) + 1).trim()]).filter(([k]) => k))
const splitArgs = (text: string) => (text.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map((a) => a.replace(/^["']|["']$/g, ''))

/** MCP: this app as an MCP server for outside clients, and the user's MCP servers for the built-in agent. */
export function McpPane() {
  const [servers, setServers] = useState<McpServer[]>([])
  const [self, setSelf] = useState<McpSelf | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [tests, setTests] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const settings = useBot((s) => s.settings)
  const reload = () => listMcp().then((r) => { setServers(r.servers); setSelf(r.self) }).catch((e) => setError(String(e?.message ?? e)))
  useEffect(() => { void reload() }, [])
  const toggle = (key: string, on: boolean) => void saveSettings({ [key]: on })
  const save = async () => {
    if (!draft) return
    try {
      const body = {
        name: draft.name.trim() || draft.command || draft.url, transport: draft.transport, command: draft.command.trim(), args: splitArgs(draft.args), cwd: draft.cwd.trim(), url: draft.url.trim(), enabled: draft.enabled,
        ...(draft.env.trim() || draft.headers.trim() ? { secret: { env: pairs(draft.env, '='), headers: pairs(draft.headers, ':') } } : {}),
      }
      await saveMcp(body, draft.id)
      setDraft(null)
      void reload()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  const test = async (id: string) => {
    setTests((t) => ({ ...t, [id]: '连接中…' }))
    const r = await testMcp(id).catch((e) => ({ ok: false, error: String(e) }))
    setTests((t) => ({ ...t, [id]: r.ok ? `连接成功，${'tools' in r ? r.tools?.length ?? 0 : 0} 个工具：${'tools' in r ? (r.tools ?? []).map((x) => x.name).slice(0, 12).join('、') : ''}` : `失败：${r.error}` }))
    void reload()
  }
  return (
    <div className="cs-pane">
      <div className="cs-pane-head"><div><h2>MCP</h2><p>两个方向：让外部的 AI 客户端操作这个画布；也可以接入你自己的 MCP 服务，给内置 Agent 用。</p></div></div>
      <section className="cs-section">
        <h3>本应用作为 MCP 服务</h3>
        <label className="cs-check"><input type="checkbox" checked={!!settings['enable-mcp']} onChange={(e) => toggle('enable-mcp', e.target.checked)} />开启画布 MCP 服务</label>
        <label className="cs-check"><input type="checkbox" checked={!!settings['bot-external-runs']} onChange={(e) => toggle('bot-external-runs', e.target.checked)} />允许外部客户端发起生成（会消耗渠道额度）</label>
        {self && (
          <>
            <div className="cs-copy"><code>{self.url}</code><button className="cs-btn is-small" onClick={() => void navigator.clipboard.writeText(self.url)}>复制地址</button></div>
            <small className="cs-hint">在 Claude Desktop、Cursor、Codex 等支持“可流式 HTTP”的客户端里添加这个地址。示例配置：</small>
            <pre className="cs-pre">{self.configJson}</pre>
            <small className="cs-hint">{self.note}</small>
          </>
        )}
      </section>
      <section className="cs-section">
        <div className="cs-row"><h3>给内置 Agent 用的 MCP 服务</h3><button className="cs-btn is-primary" onClick={() => setDraft(blank())}>+ 添加</button></div>
        {error && <div className="cs-note is-error">{error}</div>}
        {!servers.length && !draft && <div className="cs-empty">例如联网搜索、文件系统、数据库。stdio 类型填启动命令（如 npx -y @modelcontextprotocol/server-filesystem D:\素材），HTTP 类型填服务地址。</div>}
        {servers.map((s) => (
          <div key={s.id} className={`cs-card${s.enabled ? '' : ' is-off'}`}>
            <div className="cs-card-main">
              <b>{s.name}</b>
              <small>{s.transport === 'stdio' ? `${s.command} ${(s.args ?? []).join(' ')}` : s.url}</small>
              <div className="cs-tags">
                <span className="cs-tag">{s.transport}</span>
                {s.status.connected && <span className="cs-tag is-ok">{s.status.tools} 个工具</span>}
                {s.status.error && <span className="cs-tag is-warn" title={s.status.error}>连接失败</span>}
              </div>
              {tests[s.id] && <small className="cs-hint">{tests[s.id]}</small>}
            </div>
            <div className="cs-card-actions">
              <label className="cs-switch"><input type="checkbox" checked={s.enabled} onChange={async (e) => { await saveMcp({ enabled: e.target.checked }, s.id); void reload() }} /><span /></label>
              <button className="cs-btn" onClick={() => void test(s.id)}>测试</button>
              <button className="cs-btn" onClick={() => setDraft({ id: s.id, name: s.name, transport: s.transport, command: s.command ?? '', args: (s.args ?? []).join(' '), cwd: s.cwd ?? '', url: s.url ?? '', env: '', headers: '', enabled: s.enabled })}>编辑</button>
              <button className="cs-btn is-danger" onClick={async () => { if (await ask({ title: '删除 MCP 服务', message: `删除“${s.name}”？`, confirm: '删除', danger: true })) { await deleteMcp(s.id); void reload() } }}>删除</button>
            </div>
          </div>
        ))}
        {draft && (
          <div className="cs-form cs-boxed">
            <label><span>名称</span><input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></label>
            <label><span>类型</span>
              <select value={draft.transport} onChange={(e) => setDraft({ ...draft, transport: e.target.value as Draft['transport'] })}>
                <option value="stdio">stdio（本机命令）</option>
                <option value="http">可流式 HTTP</option>
                <option value="sse">SSE（旧版）</option>
              </select>
            </label>
            {draft.transport === 'stdio' ? (
              <>
                <label><span>命令</span><input value={draft.command} placeholder="npx" onChange={(e) => setDraft({ ...draft, command: e.target.value })} /></label>
                <label><span>参数</span><input value={draft.args} placeholder="-y @modelcontextprotocol/server-filesystem D:\素材" onChange={(e) => setDraft({ ...draft, args: e.target.value })} /></label>
                <label><span>工作目录</span><input value={draft.cwd} onChange={(e) => setDraft({ ...draft, cwd: e.target.value })} /></label>
                <label><span>环境变量</span><textarea rows={3} value={draft.env} placeholder={draft.id ? '已保存的不显示；填写会覆盖。每行 KEY=VALUE' : '每行 KEY=VALUE，加密保存'} onChange={(e) => setDraft({ ...draft, env: e.target.value })} /></label>
              </>
            ) : (
              <>
                <label><span>地址</span><input value={draft.url} placeholder="https://example.com/mcp" onChange={(e) => setDraft({ ...draft, url: e.target.value })} /></label>
                <label><span>请求头</span><textarea rows={3} value={draft.headers} placeholder={draft.id ? '已保存的不显示；填写会覆盖。每行 Name: value' : '每行 Name: value，例如 Authorization: Bearer xxx，加密保存'} onChange={(e) => setDraft({ ...draft, headers: e.target.value })} /></label>
              </>
            )}
            <div className="cs-row"><button className="cs-btn" onClick={() => setDraft(null)}>取消</button><button className="cs-btn is-primary" onClick={() => void save()}>保存</button></div>
          </div>
        )}
      </section>
    </div>
  )
}
