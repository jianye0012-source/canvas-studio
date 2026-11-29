import { jsonInit, request, requestJson, trimBase, type ChatMessage, type ChatRequest, type ChatResult, type Conn, type Protocol, type ToolCall } from '../protocol'
import { inferKinds } from '../infer'
import { sseJson } from './openai'

const headersOf = (c: Conn): Record<string, string> => ({
  'anthropic-version': '2023-06-01',
  ...(c.secret.apiKey ? { 'x-api-key': c.secret.apiKey, Authorization: `Bearer ${c.secret.apiKey}` } : {}),
  ...c.headers,
})

function toAnthropic(messages: ChatMessage[]) {
  const out: any[] = []
  const push = (role: 'user' | 'assistant', blocks: any[]) => {
    const last = out[out.length - 1]
    if (last && last.role === role) last.content.push(...blocks)
    else out.push({ role, content: blocks })
  }
  for (const m of messages) {
    if (m.role === 'system') continue
    if (m.role === 'tool') {
      const text = typeof m.content === 'string' ? m.content : m.content.map((p) => (p.type === 'text' ? p.text : '')).join('\n')
      push('user', [{ type: 'tool_result', tool_use_id: m.tool_call_id, content: text || '(empty)' }])
      continue
    }
    const blocks: any[] = typeof m.content === 'string'
      ? (m.content ? [{ type: 'text', text: m.content }] : [])
      : m.content.map((p) => (p.type === 'text' ? { type: 'text', text: p.text } : { type: 'image', source: { type: 'base64', media_type: p.mime, data: p.data } }))
    if (m.role === 'assistant') for (const t of m.tool_calls ?? []) blocks.push({ type: 'tool_use', id: t.id, name: t.name, input: t.arguments })
    if (blocks.length) push(m.role === 'assistant' ? 'assistant' : 'user', blocks)
  }
  return out
}

async function chat(c: Conn, model: string, req: ChatRequest): Promise<ChatResult> {
  const base = trimBase(c.baseUrl)
  const system = [req.system, ...req.messages.filter((m) => m.role === 'system').map((m) => (typeof m.content === 'string' ? m.content : ''))].filter(Boolean).join('\n\n')
  const body: Record<string, unknown> = {
    model,
    max_tokens: req.maxTokens ?? 8192,
    messages: toAnthropic(req.messages),
    ...(system ? { system } : {}),
    ...(req.temperature !== undefined ? { temperature: req.temperature } : {}),
    ...(req.tools?.length ? { tools: req.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.parameters })) } : {}),
  }
  const stream = !!(req.onDelta || req.onReasoning)
  if (!stream) {
    const data = await requestJson(`${base}/messages`, { ...jsonInit('POST', body, headersOf(c), req.signal), timeout: 600_000 })
    let text = ''
    let reasoning = ''
    const toolCalls: ToolCall[] = []
    for (const b of data.content ?? []) {
      if (b.type === 'text') text += b.text
      if (b.type === 'thinking') reasoning += b.thinking ?? ''
      if (b.type === 'tool_use') toolCalls.push({ id: b.id, name: b.name, arguments: b.input ?? {} })
    }
    return { text: text.trim(), reasoning: reasoning || undefined, toolCalls, usage: { input: data.usage?.input_tokens, output: data.usage?.output_tokens } }
  }
  const res = await request(`${base}/messages`, { ...jsonInit('POST', { ...body, stream: true }, headersOf(c), req.signal), timeout: 600_000 })
  let text = ''
  let reasoning = ''
  const blocks: Record<number, { type: string; id?: string; name?: string; json: string }> = {}
  const usage: ChatResult['usage'] = {}
  for await (const ev of sseJson(res)) {
    if (ev.type === 'message_start') usage.input = ev.message?.usage?.input_tokens
    if (ev.type === 'message_delta' && ev.usage) usage.output = ev.usage.output_tokens
    if (ev.type === 'content_block_start') blocks[ev.index] = { type: ev.content_block?.type, id: ev.content_block?.id, name: ev.content_block?.name, json: '' }
    if (ev.type === 'content_block_delta') {
      const d = ev.delta
      if (d?.type === 'text_delta') { text += d.text; req.onDelta?.(d.text) }
      if (d?.type === 'thinking_delta') { reasoning += d.thinking; req.onReasoning?.(d.thinking) }
      if (d?.type === 'input_json_delta' && blocks[ev.index]) blocks[ev.index].json += d.partial_json
    }
    if (ev.type === 'error') throw new Error(ev.error?.message ?? 'stream error')
  }
  const toolCalls: ToolCall[] = Object.values(blocks).filter((b) => b.type === 'tool_use').map((b) => {
    let args: Record<string, unknown> = {}
    try { args = b.json ? JSON.parse(b.json) : {} } catch { /* keep empty */ }
    return { id: b.id ?? '', name: b.name ?? '', arguments: args }
  })
  return { text: text.trim(), reasoning: reasoning || undefined, toolCalls, usage }
}

export const anthropic: Protocol = {
  id: 'anthropic',
  label: 'Anthropic Claude',
  defaultBaseUrl: 'https://api.anthropic.com/v1',
  baseHint: '填到 /v1 为止，例如 https://api.anthropic.com/v1',
  keyFields: ['apiKey'],
  async listModels(c) {
    const base = trimBase(c.baseUrl)
    const ids: string[] = []
    let after = ''
    for (let page = 0; page < 10; page++) {
      const data = await requestJson(`${base}/models?limit=1000${after ? `&after_id=${encodeURIComponent(after)}` : ''}`, { headers: headersOf(c), timeout: 20_000 })
      for (const m of data.data ?? []) ids.push(String(m.id))
      if (!data.has_more || !data.last_id) break
      after = data.last_id
    }
    return ids.map((id) => ({ id, kinds: inferKinds(id, 'anthropic') }))
  },
  chat,
}
