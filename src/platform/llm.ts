import { api } from './gateway/api'
import { t } from './i18n'
import { fill } from './prompt'
import optimize from './prompts/optimize.md?raw'
import writer from './prompts/writer.md?raw'

export const WRITER_SYSTEM = fill(writer)

export const OPTIMIZE_SYSTEM = fill(optimize)

/** An ask() failure that Agent settings can fix: the Agent is off, no agent is available, the default agent can't read images, or the agent call failed. */
export class AgentError extends Error {}

const agentFixable = (status: number, error: string) => status === 502 || status === 403 || error.includes('Agent settings')

const clean = (text: string) => text.replace(/<think>[\s\S]*?<\/think>/g, '').trim()

/** Asks the default agent. With `job`, the server keeps the request running when the page goes away; `askAgain(job)` collects it. */
export async function ask(prompt: string, system: string, images: string[] = [], job = ''): Promise<string> {
  const res = await api('/comfyreel/bot/complete', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: prompt, system, images, ...(job ? { job } : {}) }) })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    const error = res.status === 403 ? t('llm.agentOff') : String(body.error ?? t('llm.agentCallFailed', res.status))
    throw agentFixable(res.status, error) ? new AgentError(error) : new Error(error)
  }
  return clean(body.text as string)
}

const ASK_POLL_MS = 3000

/** The answer of an ask() started with `job` by a page that went away: waits while it runs; null when the server no longer knows it. */
const ASK_FAILURES = 5

export async function askAgain(job: string, alive: () => boolean = () => true): Promise<string | null> {
  let failures = 0
  for (;;) {
    const res = await api(`/comfyreel/bot/complete/${encodeURIComponent(job)}`).catch(() => null)
    // a 404 means the server no longer knows the job; other failures are worth a few retries, not an endless loop
    if (res?.status === 404) return null
    if (res?.ok) {
      failures = 0
      const body = await res.json().catch(() => ({ status: 'unknown' }))
      if (body.status === 'done') return clean(String(body.text))
      if (body.status === 'error') throw new Error(String(body.error))
      if (body.status === 'unknown') return null
    } else {
      failures++
      if (failures >= ASK_FAILURES) throw new Error('与本地服务的连接中断：请确认应用还在运行，再重试')
    }
    if (!alive()) return null
    await new Promise((r) => setTimeout(r, ASK_POLL_MS * Math.min(failures + 1, 4)))
  }
}

export const optimizePrompt = (prompt: string, images: string[]) => ask(prompt, OPTIMIZE_SYSTEM, images.slice(0, 1))
