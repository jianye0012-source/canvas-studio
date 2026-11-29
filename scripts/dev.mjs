// Development: the local server (restarts on change) and Vite with hot reload. Open http://127.0.0.1:5173
import { spawn } from 'node:child_process'

const run = (cmd, args) => spawn(cmd, args, { stdio: 'inherit', shell: process.platform === 'win32' })
const procs = [run('npx', ['tsx', 'watch', 'server/standalone.ts']), run('npx', ['vite'])]
const stop = () => { for (const p of procs) p.kill(); process.exit(0) }
process.on('SIGINT', stop)
process.on('SIGTERM', stop)
