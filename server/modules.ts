import type { ServiceModule } from './services'
import { TaskRunner, taskRoutes } from './tasks/runner'

/** Every service module, in start order. */
export const MODULES: ServiceModule[] = [
  (ctx, s) => {
    const tasks = new TaskRunner(ctx, s.channels)
    s.tasks = tasks
    s.routes.push((app) => taskRoutes(app, tasks))
  },
]
