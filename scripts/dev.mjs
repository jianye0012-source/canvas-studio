// Development: the local server (restarts on change) and Vite with hot reload. Open http://127.0.0.1:5173
import { spawn } from 'node:child_process'

const run = (cmd, args, env = {}) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32', env: { ...process.env, ...env } })
// the server always takes 8189 (Vite proxies to it), even when the shell has PORT set for Vite
const procs = [run('npx', ['tsx', 'watch', 'server/standalone.ts'], { PORT: process.env.CANVAS_PORT ?? '8189' }), run('npx', ['vite'])]
const stop = () => { for (const p of procs) p.kill(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
