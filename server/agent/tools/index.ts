import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync, appendFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'

import type { Ctx } from '../../context'
import { newId, nowMs } from '../../db'
import { inside, workspacePath } from '../../files'
import { parseJson } from '../../http'
import { askSpec, RUN_APPROVAL_KIND } from '../asks'
import type { CommandRelay } from '../relay'
import { CANVAS_TOOLS, WAIT_MAX_S, WAIT_TOOL } from './canvas'
import type { ToolCtx, ToolDef, ToolResult } from './types'

const schema = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false })
const OPTIONS = { type: 'array', items: schema({ id: { type: 'string' }, label: { type: 'string' }, description: { type: 'string' } }, ['id', 'label']) }
const PATH = { type: 'string', description: 'path inside the project workspace, e.g. notes/outline.md' }
const STEP = schema({ title: { type: 'string' }, detail: { type: 'string' }, status: { type: 'string', enum: ['pending', 'running', 'done', 'skipped'] }, nodes: { type: 'array', items: { type: 'string' } } }, ['title'])

/** Every tool of the canvas MCP server and the built-in agent. */
export function buildTools(ctx: Ctx, relay: CommandRelay, info: () => Record<string, unknown>): Record<string, ToolDef> {
  const workspace = (project: string) => {
    const dir = workspacePath(ctx, project)
    if (!dir) throw new Error(`unknown project ${JSON.stringify(project)}`)
    mkdirSync(dir, { recursive: true })
    return dir
  }
  const projects = () => ctx.db.prepare('SELECT id, name, updated FROM projects WHERE trashed IS NULL ORDER BY updated DESC').all() as { id: string; name: string; updated: number }[]
  const loadProject = (id: string) => {
    const row = ctx.db.prepare('SELECT data FROM projects WHERE id = ?').get(id) as { data: string } | undefined
    if (!row) throw new Error(`no canvas ${id}; call canvases list for ids`)
    return parseJson<any>(row.data, {})
  }
  const nodeView = (n: any) => {
    const data = n?.data ?? {}
    const outputs: string[] = Array.isArray(data.outputs) ? data.outputs : []
    const out = outputs[data.current] ?? outputs[0]
    return { id: n.id, type: n.type, name: data.name ?? '', ...(data.prompt ? { prompt: String(data.prompt).slice(0, 300) } : {}), ...(data.text ? { text: String(data.text).slice(0, 300) } : {}), ...(out ? { output: out } : {}) }
  }

  const tools: Record<string, ToolDef> = {
    server_info: {
      description: 'Canvas Studio status: the open project, this chat and how many generation tasks are running.',
      inputSchema: schema({}),
      handler: async (_a, t) => ({ app: 'Canvas Studio', project: t.project || null, chat: t.chatId || null, ...info() }),
    },
    ...CANVAS_TOOLS,
    wait_nodes: WAIT_TOOL,
    ask_user: {
      description: 'Pause and ask the user in the chat panel; blocks until they answer (or a few minutes pass). Use when a decision genuinely belongs to the user: creative direction, destructive actions, long generations. One question: prompt + options; set min/max_selections for multi-select and allow_other to accept free text. Several related questions at once: pass questions[] instead (each {id, prompt, options, max_selections, allow_other, required}). Returns {status, selected, other_text} or, for questions[], {status, answers}; status cancelled/expired means no answer, don\'t retry immediately.',
      inputSchema: { type: 'object', properties: { prompt: { type: 'string' }, options: OPTIONS, min_selections: { type: 'integer' }, max_selections: { type: 'integer' }, allow_other: { type: 'boolean' }, questions: { type: 'array', items: schema({ id: { type: 'string' }, prompt: { type: 'string' }, options: OPTIONS, max_selections: { type: 'integer' }, allow_other: { type: 'boolean' }, required: { type: 'boolean' } }, ['prompt']) } }, additionalProperties: false },
      needsChat: true,
      handler: async (args, t) => {
        if (!t.turn) throw new Error('ask_user is only available inside agent chats')
        const spec = askSpec(args)
        const outcome = await t.turn.ask(spec)
        if (outcome.status !== 'answered') return { status: outcome.status, note: 'the user did not answer; proceed conservatively or end the turn' }
        return spec.questions ? { status: 'answered', answers: outcome.answers } : { status: 'answered', selected: outcome.selected ?? [], other_text: outcome.other_text ?? '' }
      },
    },
    plan: {
      description: 'Show the user an execution plan as a card: title and ordered steps, each with a short detail and a status (pending, running, done, skipped). Call it again with the same steps and updated statuses as you work; list the node ids each step makes in nodes once they exist. confirm=true pauses until the user approves the plan; it returns approved, or declined/revise with their feedback.',
      inputSchema: schema({ title: { type: 'string' }, steps: { type: 'array', items: STEP }, confirm: { type: 'boolean' } }, ['title', 'steps']),
      needsChat: true,
      handler: async (args, t) => {
        const steps = Array.isArray(args.steps) ? args.steps.filter((s: any) => s && String(s.title ?? '').trim()) : []
        if (!steps.length) throw new Error('steps needs at least one step with a title')
        if (!args.confirm || !t.turn) return { status: 'shown', steps: steps.length }
        const outcome = await t.turn.ask({ prompt: String(args.title ?? 'plan'), options: [{ id: 'run', label: 'run' }, { id: 'cancel', label: 'cancel' }], min_selections: 1, max_selections: 1, allow_other: true, kind: 'plan' })
        const selected = outcome.selected ?? []
        if (outcome.status === 'answered' && selected.includes('run')) return { status: 'approved', note: 'carry out the plan; call plan again with updated step statuses as you go' }
        if (outcome.status === 'answered') return { status: outcome.other_text ? 'revise' : 'declined', feedback: outcome.other_text ?? '', note: 'do not carry out this plan; revise it from the feedback or ask what to change' }
        return { status: outcome.status, note: 'the user did not answer; do not carry out the plan' }
      },
    },
    handoff: {
      description: 'Offer the user to continue a request in a new chat of another creation mode (omni, original, adapt, directing). The user sees a card; end your turn with one short sentence and do not do the work here.',
      inputSchema: schema({ mode: { type: 'string', enum: ['omni', 'original', 'adapt', 'directing'] }, request: { type: 'string' }, title: { type: 'string' } }, ['mode', 'request']),
      needsChat: true,
      handler: async (args) => {
        if (!String(args.request ?? '').trim()) throw new Error('request is required')
        return { status: 'offered', note: 'the user now sees a card to continue this request in a new chat in that mode; end your turn with one short sentence and do not do the work here' }
      },
    },
    suggest_prompts: {
      description: 'Propose better prompts for canvas nodes as a card in the chat; the user applies them one by one or all at once, and can revert. items: {id: node id, prompt: the full new prompt, note: one short line on what changed}. Read the nodes with get_canvas first.',
      inputSchema: schema({ title: { type: 'string' }, items: { type: 'array', items: schema({ id: { type: 'string' }, prompt: { type: 'string' }, note: { type: 'string' } }, ['id', 'prompt']) } }, ['items']),
      needsChat: true,
      handler: async (args) => {
        const items = (Array.isArray(args.items) ? args.items : []).filter((i: any) => i?.id && i?.prompt)
        if (!items.length) throw new Error('items needs at least one {id, prompt}')
        return { status: 'shown', count: items.length, note: 'the user applies or reverts them from the card; do not change these prompts yourself, end the turn with one short sentence' }
      },
    },
    episode_check: {
      description: 'Pause after finishing an episode of a multi-episode screenplay and let the user decide: continue, write the rest without asking, or stop. Call it after each written episode except the last.',
      inputSchema: schema({ episode: { type: 'integer' }, total: { type: 'integer' }, title: { type: 'string' }, summary: { type: 'string' } }, ['episode', 'total']),
      needsChat: true,
      handler: async (args, t) => {
        const episode = Number(args.episode) || 0
        const total = Number(args.total) || 0
        if (episode < 1 || total <= episode) throw new Error('episode must be 1 or more and lower than total')
        if (!t.turn) return { status: 'continue', note: 'write the next episode' }
        const outcome = await t.turn.ask({ prompt: String(args.title ?? `Episode ${episode}`), detail: String(args.summary ?? ''), episode, total, kind: 'episode', options: [{ id: 'continue', label: 'continue' }, { id: 'all', label: 'all' }, { id: 'stop', label: 'stop' }], min_selections: 1, max_selections: 1, allow_other: true })
        const selected = outcome.selected ?? []
        if (outcome.status !== 'answered' || selected.includes('stop')) return { status: 'stop', note: 'stop writing episodes now; end the turn with a one-line summary' }
        return { status: 'continue', note: `write the next episode${selected.includes('all') ? ' and every later one without calling episode_check again' : ''}`, ...(outcome.other_text ? { notes: outcome.other_text } : {}) }
      },
    },
    canvases: {
      description: 'The user\'s other canvases (projects). list: every canvas with id and name (query filters by name), the current one marked. read: the nodes and links of a canvas, read-only. search: find nodes by name, prompt or text across all canvases. create: a new empty canvas named name. open: show the user a card to switch to canvas id. Your other tools edit only this chat\'s canvas.',
      inputSchema: schema({ action: { type: 'string', enum: ['list', 'read', 'search', 'create', 'open'] }, id: { type: 'string' }, name: { type: 'string' }, query: { type: 'string' } }, ['action']),
      handler: async (args, t) => {
        const q = String(args.query ?? '').trim().toLowerCase()
        switch (args.action) {
          case 'list': return { canvases: projects().filter((p) => !q || p.name.toLowerCase().includes(q)).map((p) => ({ ...p, ...(p.id === t.project ? { current: true } : {}) })) }
          case 'read': {
            const p = loadProject(String(args.id ?? ''))
            return { id: args.id, name: p.name ?? '', nodes: (p.nodes ?? []).map(nodeView), links: (p.edges ?? []).map((e: any) => ({ source: e.source, target: e.target })), note: 'read-only: your tools edit only the canvas of this chat; outputs can be used as url in add_node' }
          }
          case 'search': {
            if (!q) throw new Error('search needs a query')
            const hits: unknown[] = []
            for (const entry of projects()) for (const n of loadProject(entry.id).nodes ?? []) {
              const v = nodeView(n)
              if ([v.name, (v as any).prompt, (v as any).text].join(' ').toLowerCase().includes(q)) hits.push({ canvas: entry.id, canvas_name: entry.name, ...v })
            }
            return { nodes: hits.slice(0, 40), more: Math.max(0, hits.length - 40) }
          }
          case 'create': {
            const name = String(args.name ?? '').trim()
            if (!name) throw new Error('create needs a name')
            const id = newId()
            const now = nowMs()
            ctx.db.prepare('INSERT INTO projects (id, name, data, rev, created, updated) VALUES (?, ?, ?, 1, ?, ?)').run(id, name, JSON.stringify({ name, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 }, rev: 1 }), now, now)
            return { id, name, note: 'the canvas is empty; call canvases open to offer it to the user' }
          }
          case 'open': {
            const p = loadProject(String(args.id ?? ''))
            return { status: 'offered', id: args.id, name: p.name ?? '', note: 'the user sees a card to open that canvas; end the turn after one short sentence' }
          }
          default: throw new Error('action must be one of list, read, search, create, open')
        }
      },
    },
    list_files: {
      description: 'List the text files in this project\'s workspace folder (path and size). The workspace keeps notes, outlines, research and drafts across chats; it is separate from the canvas.',
      inputSchema: schema({}),
      handler: async (_a, t) => {
        const root = workspace(t.project)
        const files: { path: string; size: number }[] = []
        const walk = (dir: string) => {
          for (const f of readdirSync(dir)) {
            const p = join(dir, f)
            if (statSync(p).isDirectory()) walk(p)
            else files.push({ path: relative(root, p).split(sep).join('/'), size: statSync(p).size })
          }
        }
        walk(root)
        return { files }
      },
    },
    read_file: {
      description: 'Read a UTF-8 text file from this project\'s workspace.',
      inputSchema: schema({ path: PATH }, ['path']),
      handler: async (args, t) => {
        const p = inside(workspace(t.project), String(args.path ?? ''))
        if (!p || !existsSync(p)) throw new Error(`no file ${args.path}`)
        return { path: args.path, text: readFileSync(p, 'utf8') }
      },
    },
    write_file: {
      description: 'Save a UTF-8 text file (Markdown, notes, outlines, lists) in this project\'s workspace; folders are created as needed. append=true adds to the end instead of replacing the file.',
      inputSchema: schema({ path: PATH, text: { type: 'string' }, append: { type: 'boolean' } }, ['path', 'text']),
      handler: async (args, t) => {
        const p = inside(workspace(t.project), String(args.path ?? ''))
        if (!p) throw new Error('the path must stay inside the workspace')
        mkdirSync(dirname(p), { recursive: true })
        if (args.append) appendFileSync(p, String(args.text ?? ''))
        else writeFileSync(p, String(args.text ?? ''))
        return { path: args.path, size: statSync(p).size }
      },
    },
  }

  // canvas tools run in the page; approvals and reviews are asked in the chat first
  for (const [name, def] of Object.entries(tools)) {
    if (!def.relay) continue
    def.handler = async (args, t) => {
      let call = args
      let report: Record<string, unknown> | null = null
      if (t.turn && def.relay!.approval) {
        const gate = await approval(name, def.relay!.approval!, args, t)
        if (gate.blocked) return gate.blocked
        call = gate.args
        report = gate.report
      }
      if (t.chatId) await relay.waitForPage(t.project, 540_000, () => t.turn?.notice({ type: 'notice', level: 'info', code: 'page_waiting', text: '画布页面已关闭：Agent 正在等它重新打开。' }))
      const timeoutS = name === 'wait_nodes' ? Math.max(1, Math.min(Number(call.timeout_s) || WAIT_MAX_S, WAIT_MAX_S)) + 15 : def.relay!.timeoutS ?? 20
      const payload = name === 'wait_nodes' ? { ...call, timeout_s: timeoutS - 15 } : call
      const result = await relay.submit(name, payload, t.project, { timeoutS, client: t.client, chat: t.chatId })
      if (report && ((report.rejected as unknown[])?.length || (report.edited as unknown[])?.length)) Object.assign(result, report, { note: 'the user reviewed the generations: rejected ones did not run, edited ones ran with the user\'s prompt' })
      return result
    }
  }
  return tools
}

/** In a chat set to "ask before generating", runs and tool calls wait for the user's go-ahead. */
async function approval(name: string, kind: string, args: Record<string, any>, t: ToolCtx): Promise<{ blocked?: unknown; args: Record<string, any>; report: Record<string, unknown> | null }> {
  if (!t.turn || !t.askMode) return { args, report: null }
  if (kind === 'review') {
    const ids: string[] = (args.ids ?? []).map(String)
    const outcome = await t.turn.ask({ prompt: 'generate', kind: 'gen_review', options: [...ids.map((i) => ({ id: i, label: i })), { id: 'always', label: 'always' }], min_selections: 0, max_selections: ids.length + 1, allow_other: true })
    if (outcome.status !== 'answered') return { blocked: { cancelled: true, status: outcome.status, note: `the review was ${outcome.status} before the user answered; nothing ran` }, args, report: null }
    const selected = outcome.selected ?? []
    if (selected.includes('always')) t.setAuto?.()
    const approved = ids.filter((i) => selected.includes(i))
    let edited: string[] = []
    try { edited = (JSON.parse(outcome.other_text || '{}').edited ?? []).map(String) } catch { /* no edits */ }
    const report = { rejected: ids.filter((i) => !approved.includes(i)), edited: edited.filter((i) => ids.includes(i)) }
    if (!approved.length) return { blocked: { cancelled: true, status: 'declined', ...report, note: 'the user rejected every proposed generation; do not retry them without new instructions' }, args, report }
    return { args: { ...args, ids: approved }, report }
  }
  const detail = String(args.prompt ?? args.tool ?? args.action ?? (args.ids ?? []).join(', '))
  const outcome = await t.turn.ask({ prompt: detail ? `${name}: ${detail}` : name, action: name, detail, options: [{ id: 'run' }, { id: 'always' }, { id: 'cancel' }], min_selections: 1, max_selections: 1, allow_other: false, kind: RUN_APPROVAL_KIND }, 45_000)
  const selected = outcome.selected ?? []
  if (outcome.status === 'answered' && selected.includes('always')) { t.setAuto?.(); return { args, report: null } }
  if (outcome.status === 'answered' && selected.includes('run')) return { args, report: null }
  return { blocked: { cancelled: true, status: outcome.status === 'answered' ? 'declined' : outcome.status, note: 'the user did not approve this run; do not retry it without new instructions' }, args, report: null }
}

/** A tool's return value as MCP content: JSON text, plus images a page sent as base64 PNGs. */
export function toResult(value: unknown, isError = false): ToolResult {
  const images: ToolResult['images'] = []
  let payload = value
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    const { pngs, _images, ...rest } = value as Record<string, any>
    for (const d of pngs ?? []) images.push({ data: String(d), mime: 'image/png' })
    for (const im of _images ?? []) images.push({ data: im.data, mime: im.mime ?? 'image/png' })
    payload = rest
  }
  return { text: typeof payload === 'string' ? payload : JSON.stringify(payload), images, isError }
}

export async function callTool(tools: Record<string, ToolDef>, name: string, args: Record<string, any>, t: ToolCtx): Promise<ToolResult> {
  const def = tools[name]
  if (!def?.handler) return { text: `unknown tool ${name}`, images: [], isError: true }
  if (def.needsChat && !t.chatId) return { text: `${name} shows a card in an agent chat; an external MCP client has no chat`, images: [], isError: true }
  try {
    return toResult(await def.handler(args ?? {}, t))
  } catch (e) {
    return { text: `${(e as Error).name ?? 'Error'}: ${(e as Error).message ?? String(e)}`, images: [], isError: true }
  }
}
