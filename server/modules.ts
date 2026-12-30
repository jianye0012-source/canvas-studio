import type { ServiceModule } from './services'
import { TaskRunner, taskRoutes } from './tasks/runner'
import { ChatStore } from './agent/store'
import { CommandRelay } from './agent/relay'
import { ExternalMcp, externalMcpRoutes } from './agent/externalMcp'
import { buildTools } from './agent/tools/index'
import { TurnRunner } from './agent/turns'
import { agentRoutes, getSettings } from './agent/routes'
import { mcpRoutes } from './agent/mcp'
import type { ToolDef } from './agent/tools/types'

/** Every service module, in start order. */
export const MODULES: ServiceModule[] = [
  (ctx, s) => {
    const tasks = new TaskRunner(ctx, s.channels)
    s.tasks = tasks
    s.routes.push((app) => taskRoutes(app, tasks))
    // before the database closes: a task that writes its last row afterwards would crash the process
    s.stop.push(() => tasks.stop())
  },
  (ctx, s) => {
    const tasks = s.tasks as TaskRunner
    const chats = new ChatStore(ctx.db)
    const relay = new CommandRelay(ctx.hub)
    const external = new ExternalMcp(ctx)
    let tools: Record<string, ToolDef> | null = null
    const allTools = () => (tools ??= buildTools(ctx, relay, () => ({ tasks_running: tasks.activeCount() })))
    const runner = new TurnRunner(ctx, chats, s.channels, allTools, external, () => getSettings(ctx))
    s.routes.push((app) => agentRoutes(app, ctx, { chats, runner, relay, channels: s.channels }))
    s.routes.push((app) => externalMcpRoutes(app, ctx, external))
    s.routes.push((app) => mcpRoutes(app, {
      tools: allTools,
      enabled: () => !!getSettings(ctx)['enable-mcp'],
      externalRuns: () => !!getSettings(ctx)['bot-external-runs'],
      projectOf: (c) => c.req.query('project') ?? relay.ownerProject(),
      version: ctx.cfg.version,
    }))
    s.stop.push(() => runner.stopAll())
    s.stop.push(() => external.closeAll())
  },
]
