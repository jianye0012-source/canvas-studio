import { useEffect, useMemo, useState } from 'react'

import { ask } from '../ui/ask'
import { loadModels } from '../generation/models'
import {
  createChannel, deleteChannel, KIND_LABEL, KINDS, listChannels, listProtocols, pingModel, probeChannel, testChannel, updateChannel,
  type Channel, type ChannelModel, type ModelKind, type Protocol,
} from './api'

const KEY_LABEL = { apiKey: 'API Key', accessKey: 'Access Key', secretKey: 'Secret Key' }

interface Draft { id?: string; name: string; protocol: string; baseUrl: string; secret: Record<string, string>; headers: string; models: ChannelModel[]; enabled: boolean; note: string }

const blank = (p?: Protocol): Draft => ({ name: '', protocol: p?.id ?? 'openai', baseUrl: p?.defaultBaseUrl ?? '', secret: {}, headers: '', models: [], enabled: true, note: '' })

function parseHeaders(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of text.split('\n')) {
    const i = line.indexOf(':')
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim()
  }
  return out
}

/** 模型渠道: the user's providers. Fill in the address and key, test it, pick the models to use. */
export function ChannelsPane() {
  const [protocols, setProtocols] = useState<Protocol[]>([])
  const [channels, setChannels] = useState<Channel[]>([])
  const [storage, setStorage] = useState('')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState('')
  const reload = async () => {
    const [p, c] = await Promise.all([listProtocols(), listChannels()])
    setProtocols(p.protocols)
    setChannels(c.channels)
    setStorage(c.secretStorage)
    void loadModels()
  }
  useEffect(() => { reload().catch((e) => setError(String(e?.message ?? e))) }, [])
  const edit = (c: Channel) => setDraft({ id: c.id, name: c.name, protocol: c.protocol, baseUrl: c.baseUrl, secret: {}, headers: Object.entries(c.headers ?? {}).map(([k, v]) => `${k}: ${v}`).join('\n'), models: c.models, enabled: c.enabled, note: c.note ?? '' })
  if (draft) return <ChannelEditor draft={draft} protocols={protocols} saved={channels.find((c) => c.id === draft.id)} onClose={() => { setDraft(null); void reload() }} />
  return (
    <div className="cs-pane">
      <div className="cs-pane-head">
        <div>
          <h2>模型渠道</h2>
          <p>添加你自己的接口和密钥。画布上的出图、视频、配音、音乐和 Agent 都从这里选模型。密钥{storage === 'keychain' ? '保存在系统钥匙串加密区' : '加密保存在本机数据目录'}，不会上传。</p>
        </div>
        <button className="cs-btn is-primary" onClick={() => setDraft(blank(protocols[0]))}>+ 添加渠道</button>
      </div>
      {error && <div className="cs-note is-error">{error}</div>}
      {!channels.length && <div className="cs-empty">还没有渠道。点“添加渠道”，选择协议（OpenAI 兼容、Claude、Gemini、火山方舟、阿里云百炼、可灵、MiniMax），填写地址和密钥后测试即可拉取模型。</div>}
      <div className="cs-list">
        {channels.map((c) => {
          const on = c.models.filter((m) => m.enabled)
          const kinds = [...new Set(on.flatMap((m) => m.kinds))].filter((k) => k !== 'embedding')
          return (
            <div key={c.id} className={`cs-card${c.enabled ? '' : ' is-off'}`}>
              <div className="cs-card-main" onClick={() => edit(c)}>
                <b>{c.name}</b>
                <small>{protocols.find((p) => p.id === c.protocol)?.label ?? c.protocol} · {c.baseUrl}</small>
                <div className="cs-tags">
                  <span className="cs-tag">{on.length} / {c.models.length} 个模型</span>
                  {kinds.map((k) => <span key={k} className="cs-tag is-kind">{KIND_LABEL[k]}</span>)}
                  {!c.hasKey && <span className="cs-tag is-warn">未填密钥</span>}
                  {c.lastTest && <span className={`cs-tag ${c.lastTest.ok ? 'is-ok' : 'is-warn'}`} title={c.lastTest.message}>{c.lastTest.ok ? `连接正常 ${c.lastTest.latencyMs ?? ''}ms` : '上次测试失败'}</span>}
                </div>
              </div>
              <div className="cs-card-actions">
                <label className="cs-switch" title={c.enabled ? '停用' : '启用'}><input type="checkbox" checked={c.enabled} onChange={async (e) => { await updateChannel(c.id, { enabled: e.target.checked }); void reload() }} /><span /></label>
                <button className="cs-btn" onClick={() => edit(c)}>编辑</button>
                <button className="cs-btn is-danger" onClick={async () => { if (await ask({ title: '删除渠道', message: `删除渠道“${c.name}”？用到它的节点会改用默认模型。`, confirm: '删除', danger: true })) { await deleteChannel(c.id); void reload() } }}>删除</button>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function ChannelEditor({ draft: start, protocols, saved, onClose }: { draft: Draft; protocols: Protocol[]; saved?: Channel; onClose: () => void }) {
  const [d, setD] = useState<Draft>(start)
  const [busy, setBusy] = useState('')
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [filter, setFilter] = useState('')
  const [kindFilter, setKindFilter] = useState<ModelKind | ''>('')
  const [manual, setManual] = useState('')
  const [pings, setPings] = useState<Record<string, string>>({})
  const protocol = protocols.find((p) => p.id === d.protocol)
  const set = (patch: Partial<Draft>) => setD((x) => ({ ...x, ...patch }))
  const pickProtocol = (id: string) => {
    const p = protocols.find((x) => x.id === id)
    const wasDefault = !d.baseUrl || protocols.some((x) => x.defaultBaseUrl === d.baseUrl)
    set({ protocol: id, ...(wasDefault && p ? { baseUrl: p.defaultBaseUrl } : {}), ...(!d.name && p ? {} : {}) })
  }
  const probe = async () => {
    setBusy('probe')
    setResult(null)
    try {
      const r = await probeChannel({ id: d.id, protocol: d.protocol, baseUrl: d.baseUrl, secret: d.secret, headers: parseHeaders(d.headers), models: d.models })
      if (r.ok) {
        set({ models: r.models ?? d.models })
        setResult({ ok: true, text: `连接成功（${r.latencyMs}ms），拉取到 ${r.count} 个模型。勾选要使用的模型后保存。` })
      } else setResult({ ok: false, text: r.error ?? '连接失败' })
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message })
    }
    setBusy('')
  }
  const save = async () => {
    setBusy('save')
    try {
      const body = { name: d.name.trim() || protocol?.label || '渠道', protocol: d.protocol, baseUrl: d.baseUrl.trim(), headers: parseHeaders(d.headers), models: d.models, enabled: d.enabled, note: d.note, secret: d.secret }
      if (d.id) await updateChannel(d.id, body)
      else await createChannel(body)
      onClose()
    } catch (e) {
      setResult({ ok: false, text: (e as Error).message })
      setBusy('')
    }
  }
  const retest = async () => {
    if (!d.id) return probe()
    setBusy('probe')
    const r = await testChannel(d.id).catch((e) => ({ ok: false, error: (e as Error).message, channel: undefined }))
    if (r.ok && r.channel) set({ models: r.channel.models })
    setResult(r.ok ? { ok: true, text: `连接成功，共 ${r.channel?.models.length ?? 0} 个模型` } : { ok: false, text: r.error ?? '连接失败' })
    setBusy('')
  }
  const shown = useMemo(() => d.models.filter((m) => (!filter || m.id.toLowerCase().includes(filter.toLowerCase()) || (m.label ?? '').toLowerCase().includes(filter.toLowerCase())) && (!kindFilter || m.kinds.includes(kindFilter))), [d.models, filter, kindFilter])
  const setModel = (id: string, patch: Partial<ChannelModel>) => set({ models: d.models.map((m) => (m.id === id ? { ...m, ...patch } : m)) })
  const toggleKind = (m: ChannelModel, k: ModelKind) => setModel(m.id, { kinds: m.kinds.includes(k) ? m.kinds.filter((x) => x !== k) : [...m.kinds, k] })
  const addManual = () => {
    const id = manual.trim()
    if (!id || d.models.some((m) => m.id === id)) return
    // no kinds: the server infers them from the id, which for RunningHub is the endpoint path
    set({ models: [...d.models, { id, enabled: true, source: 'manual' } as ChannelModel] })
    setManual('')
  }
  const keyed = !!saved?.hasKey
  return (
    <div className="cs-pane">
      <div className="cs-pane-head">
        <div><h2>{d.id ? `编辑渠道：${saved?.name ?? ''}` : '添加渠道'}</h2><p>接口地址填到版本号为止（例如 …/v1）。中转站一般选“OpenAI 兼容”。</p></div>
        <button className="cs-btn" onClick={onClose}>返回列表</button>
      </div>
      <div className="cs-form">
        <label><span>名称</span><input value={d.name} placeholder={protocol?.label} onChange={(e) => set({ name: e.target.value })} /></label>
        <label><span>协议</span>
          <select value={d.protocol} onChange={(e) => pickProtocol(e.target.value)}>
            {protocols.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </label>
        <label><span>接口地址</span><input value={d.baseUrl} placeholder={protocol?.defaultBaseUrl} onChange={(e) => set({ baseUrl: e.target.value })} /></label>
        {protocol?.baseHint && <small className="cs-hint">{protocol.baseHint}</small>}
        {(protocol?.keyFields ?? ['apiKey']).map((k) => (
          <label key={k}><span>{KEY_LABEL[k]}</span>
            <input type="password" autoComplete="off" value={d.secret[k] ?? ''} placeholder={keyed ? `已保存（${saved?.keyHint}），留空则不修改` : `填写 ${KEY_LABEL[k]}`} onChange={(e) => set({ secret: { ...d.secret, [k]: e.target.value } })} />
          </label>
        ))}
        <details className="cs-more">
          <summary>高级</summary>
          <label><span>额外请求头</span><textarea rows={3} value={d.headers} placeholder={'每行一个，例如\nX-Team: studio'} onChange={(e) => set({ headers: e.target.value })} /></label>
          <label><span>备注</span><input value={d.note} onChange={(e) => set({ note: e.target.value })} /></label>
        </details>
        <div className="cs-row">
          <button className="cs-btn is-primary" disabled={!!busy} onClick={() => void (d.id ? retest() : probe())}>{busy === 'probe' ? '测试中…' : '测试并拉取模型'}</button>
          {d.id && <button className="cs-btn" disabled={!!busy} onClick={() => void probe()} title="用表单里的地址和密钥（还没保存）测试">用当前填写测试</button>}
          {result && <span className={`cs-note ${result.ok ? 'is-ok' : 'is-error'}`}>{result.text}</span>}
        </div>
      </div>
      <div className="cs-models">
        <div className="cs-models-head">
          <b>模型（{d.models.filter((m) => m.enabled).length} / {d.models.length} 启用）</b>
          <input placeholder="搜索模型" value={filter} onChange={(e) => setFilter(e.target.value)} />
          <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as ModelKind | '')}>
            <option value="">全部类型</option>
            {KINDS.map((k) => <option key={k} value={k}>{KIND_LABEL[k]}</option>)}
          </select>
          <button className="cs-btn" onClick={() => set({ models: d.models.map((m) => (shown.includes(m) ? { ...m, enabled: true } : m)) })}>全选</button>
          <button className="cs-btn" onClick={() => set({ models: d.models.map((m) => (shown.includes(m) ? { ...m, enabled: false } : m)) })}>全不选</button>
        </div>
        {!d.models.length && <div className="cs-empty">填写地址和密钥后点“测试并拉取模型”。没有模型列表接口的服务会给出常用预设，也可以在下面手动添加模型 ID。</div>}
        <div className="cs-model-list">
          {shown.map((m) => (
            <div key={m.id} className={`cs-model${m.enabled ? '' : ' is-off'}`}>
              <input type="checkbox" checked={m.enabled} onChange={(e) => setModel(m.id, { enabled: e.target.checked })} />
              <div className="cs-model-name"><b title={m.id}>{m.label || m.id}</b>{m.label && <small>{m.id}</small>}{m.source !== 'fetched' && <small className="cs-src">{m.source === 'preset' ? '预设' : '手动'}</small>}</div>
              <div className="cs-kinds">
                {KINDS.filter((k) => k !== 'embedding' || m.kinds.includes(k)).map((k) => (
                  <button key={k} className={`cs-kind${m.kinds.includes(k) ? ' is-on' : ''}`} onClick={() => toggleKind(m, k)}>{KIND_LABEL[k]}</button>
                ))}
              </div>
              {d.id && m.kinds.includes('text') && <button className="cs-btn is-small" title="发一条很短的消息试试这个模型" onClick={async () => { setPings((p) => ({ ...p, [m.id]: '…' })); const r = await pingModel(d.id!, m.id).catch((e) => ({ ok: false, error: String(e) })); setPings((p) => ({ ...p, [m.id]: r.ok ? `✓ ${'latencyMs' in r ? r.latencyMs : ''}ms` : `✗ ${r.error ?? ''}` })) }}>试连</button>}
              {pings[m.id] && <small className="cs-ping" title={pings[m.id]}>{pings[m.id]}</small>}
              {m.source === 'manual' && <button className="cs-btn is-small" onClick={() => set({ models: d.models.filter((x) => x.id !== m.id) })}>移除</button>}
            </div>
          ))}
        </div>
        <div className="cs-row">
          <input className="cs-input" placeholder="手动添加模型 ID（如推理接入点 ep-xxxx）" value={manual} onChange={(e) => setManual(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addManual()} />
          <button className="cs-btn" onClick={addManual}>添加</button>
        </div>
      </div>
      <div className="cs-footer">
        <label className="cs-check"><input type="checkbox" checked={d.enabled} onChange={(e) => set({ enabled: e.target.checked })} />启用这个渠道</label>
        <button className="cs-btn" onClick={onClose}>取消</button>
        <button className="cs-btn is-primary" disabled={busy === 'save' || !d.baseUrl.trim()} onClick={() => void save()}>{busy === 'save' ? '保存中…' : '保存'}</button>
      </div>
    </div>
  )
}
