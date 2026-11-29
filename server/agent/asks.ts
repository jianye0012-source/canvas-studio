import { newId } from '../db'

export const ASK_TIMEOUT_MS = 540_000
export const RUN_APPROVAL_KIND = 'run_approval'

export interface AskOutcome { status: 'answered' | 'expired' | 'cancelled'; selected?: string[]; other_text?: string; answers?: Record<string, { selected: string[]; other_text: string }> }

interface PendingAsk { id: string; chatId: string; messageId: string; spec: Record<string, any>; resolve: (o: AskOutcome) => void }

/** Questions the agent asked in a chat, waiting for the user's answer in the panel. */
export class Asks {
  private pending = new Map<string, PendingAsk>()

  create(chatId: string, messageId: string, spec: Record<string, any>, timeoutMs = ASK_TIMEOUT_MS): { id: string; done: Promise<AskOutcome> } {
    const id = newId(6)
    let resolve!: (o: AskOutcome) => void
    const done = new Promise<AskOutcome>((r) => { resolve = r })
    const timer = setTimeout(() => this.resolve(id, { status: 'expired' }), timeoutMs)
    this.pending.set(id, { id, chatId, messageId, spec, resolve: (o) => { clearTimeout(timer); resolve(o) } })
    return { id, done }
  }

  get(id: string) {
    return this.pending.get(id)
  }

  resolve(id: string, outcome: AskOutcome): boolean {
    const ask = this.pending.get(id)
    if (!ask) return false
    this.pending.delete(id)
    ask.resolve(outcome)
    return true
  }

  cancelChat(chatId: string) {
    for (const a of [...this.pending.values()]) if (a.chatId === chatId) this.resolve(a.id, { status: 'cancelled' })
  }
}

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v))

function options(raw: unknown): { id: string; label: string; description?: string }[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((o) => o && typeof o === 'object').map((o: any, i) => ({ id: str(o.id) || `o${i + 1}`, label: str(o.label) || str(o.id), ...(o.description ? { description: str(o.description) } : {}) }))
}

/** A question as the panel shows it, with the defaults filled in. */
export function askSpec(args: Record<string, any>): Record<string, any> {
  if (Array.isArray(args.questions) && args.questions.length) {
    const questions = args.questions.map((q: any, i: number) => {
      const opts = options(q.options)
      return { id: str(q.id) || `q${i + 1}`, prompt: str(q.prompt), options: opts, max_selections: Math.max(1, Number(q.max_selections) || 1), allow_other: q.allow_other ?? !opts.length, required: q.required !== false }
    })
    return { prompt: str(args.prompt), questions }
  }
  const opts = options(args.options)
  if (!str(args.prompt).trim()) throw new Error('ask_user needs a prompt')
  const max = Math.max(1, Number(args.max_selections) || 1)
  return { prompt: str(args.prompt), options: opts, min_selections: Math.max(0, Math.min(max, Number(args.min_selections ?? (opts.length ? 1 : 0)) || 0)), max_selections: max, allow_other: args.allow_other ?? !opts.length }
}

/** The user's answer, checked against the question. */
export function parseAnswer(spec: Record<string, any>, body: Record<string, any>): Omit<AskOutcome, 'status'> {
  if (Array.isArray(spec.questions)) {
    const answers: Record<string, { selected: string[]; other_text: string }> = {}
    const raw = body.answers && typeof body.answers === 'object' ? body.answers : {}
    for (const q of spec.questions) {
      const a = raw[q.id] ?? {}
      answers[q.id] = { selected: Array.isArray(a.selected) ? a.selected.map(str) : [], other_text: str(a.other_text) }
    }
    return { answers }
  }
  const selected = Array.isArray(body.selected) ? body.selected.map(str) : []
  const other = str(body.other_text)
  const known = new Set((spec.options ?? []).map((o: { id: string }) => o.id))
  const kept = spec.kind === 'gen_review' || spec.kind === RUN_APPROVAL_KIND ? selected : selected.filter((s: string) => known.has(s))
  if (kept.length > (spec.max_selections ?? 1) && spec.kind !== 'gen_review') throw new Error('too many choices')
  return { selected: kept, other_text: other }
}
