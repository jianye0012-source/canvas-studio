// Copies the vendored 款研 (kuanyan) source into dist/kuanyan, same spot Electron looks for it
// (see electron/main.ts). Plain copy, no bundling: tool/local.mjs builds itself on first run.
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'kuanyan')
const dest = join(root, 'dist', 'kuanyan')

if (!existsSync(src)) throw new Error(`missing ${src}`)
rmSync(dest, { recursive: true, force: true })
mkdirSync(dest, { recursive: true })
for (const entry of ['tool', 'brands-seed.json', '.openai', 'package.json', '启动选款工具.cmd']) {
  const from = join(src, entry)
  if (existsSync(from)) cpSync(from, join(dest, entry), { recursive: true })
}
console.log('Copied kuanyan to dist/kuanyan')
