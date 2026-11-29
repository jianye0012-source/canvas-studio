import type { Hub } from '../hub'
import { newId } from '../db'
import { sleep } from '../http'

export const COMMAND_EVENT = 'comfyreel-mcp-command'
export const CHANGED_EVENT = 'comfyreel-canvas-changed'

interface Pending { resolve: (v: any) => void; reject: (e: Error) => void; timer: NodeJS.Timeout; client: string }

/** Sends canvas commands to the page that has the project open and waits for its answer. */
export class CommandRelay {
  private pages = new Map<string, { project: string; at: number }>()
  private pending = new Map<string, Pending>()
  private tick = 0

  constructor(private hub: Hub) {
    hub.onClose((client) => {
      for (const [id, p] of this.pending) if (p.client === client) {
        clearTimeout(p.timer)
        this.pending.delete(id)
        p.reject(new PageGone('the canvas page was closed before it answered'))
      }
    })
  }

  noteClient(client: string, project: string) {
    for (const c of [...this.pages.keys()]) if (!this.hub.isLive(c)) this.pages.delete(c)
    if (client) this.pages.set(client, { project, at: ++this.tick })
  }

  /** The page that shows the project, the preferred one when it does. */
  owner(project: string, preferred = ''): string | null {
    const live = [...this.pages.entries()].filter(([c, p]) => this.hub.isLive(c) && (!project || p.project === project))
    if (preferred && live.some(([c]) => c === preferred)) return preferred
    return live.sort((a, b) => b[1].at - a[1].at)[0]?.[0] ?? null
  }

  /** The project of the page used last, for an MCP client that names none. */
  ownerProject(): string {
    const client = this.owner('')
    return client ? this.pages.get(client)?.project ?? '' : ''
  }

  async submit(action: string, args: Record<string, unknown>, project: string, opts: { timeoutS?: number; client?: string; chat?: string } = {}): Promise<any> {
    const client = this.owner(project, opts.client)
    if (!client) throw new Error(`没有打开项目 ${project || '(任意)'} 的画布页面：请在窗口里打开这个画布后重试`)
    const id = newId(8)
    const timeout = (opts.timeoutS ?? 20) * 1000
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`画布页面在 ${Math.round(timeout / 1000)} 秒内没有回应 ${action}：请保持该项目在窗口中打开`))
      }, timeout)
      this.pending.set(id, { resolve, reject, timer, client })
      this.hub.send(COMMAND_EVENT, { id, action, project: this.pages.get(client)?.project ?? project, args, chat: opts.chat ?? '' }, client)
    })
  }

  resolve(body: { command_id?: string; ok?: boolean; result?: unknown; error?: string; changed?: boolean }): { status: number; out: Record<string, unknown> } {
    const p = body.command_id ? this.pending.get(body.command_id) : undefined
    if (!p) return { status: 404, out: { error: 'unknown or expired command' } }
    clearTimeout(p.timer)
    this.pending.delete(body.command_id!)
    if (body.ok) {
      p.resolve(body.result ?? {})
      if (body.changed) this.hub.send(CHANGED_EVENT, { project: this.pages.get(p.client)?.project ?? '', client_id: p.client })
    } else p.reject(new Error(body.error || 'command failed in the canvas page'))
    return { status: 200, out: { ok: true } }
  }

  /** Waits for a page with the project to come back (an agent turn whose canvas closed). */
  async waitForPage(project: string, maxMs: number, onWait?: () => void) {
    const end = Date.now() + maxMs
    let noted = false
    while (!this.owner(project)) {
      if (Date.now() > end) throw new Error('画布页面一直没有打开：请打开该项目的画布后重试')
      if (!noted) { onWait?.(); noted = true }
      await sleep(2000)
    }
  }
}

export class PageGone extends Error {}
