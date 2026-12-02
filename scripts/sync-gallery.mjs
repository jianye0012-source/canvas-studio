// Brings gallery/ in line with upstream anhao/ai-pose-gallery-zh: the four data files the 参考图库 reads, the thumbnails they
// point to, and the upstream licence notes. Full-size originals stay upstream (downloaded on demand by server/routes/gallery.ts).
// Usage: node scripts/sync-gallery.mjs [path to an existing checkout]   (without one, a sparse clone is made in a temp folder)
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, relative, resolve } from 'node:path'

const REPO = 'https://github.com/anhao/ai-pose-gallery-zh.git'
const DATA = ['data/pose-zh.json', 'data/costume-zh.json', 'data/costume-shisei-zh.json', 'data/portrait-zh.json']
const NOTES = ['LICENSE', 'data/shisei/LICENSE-images', 'data/shisei/NOTICE']
const dest = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'gallery')

const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim()

let src = process.argv[2] ? resolve(process.argv[2]) : ''
let temp = ''
if (!src) {
  temp = mkdtempSync(join(tmpdir(), 'gallery-'))
  src = join(temp, 'repo')
  git(temp, 'clone', '-q', '--filter=blob:none', '--no-checkout', '--depth', '1', REPO, 'repo')
  git(src, 'sparse-checkout', 'init', '--no-cone')
  writeFileSync(join(src, '.git', 'info', 'sparse-checkout'), ['/thumbs/*', ...DATA, ...NOTES].map((p) => (p.startsWith('/') ? p : `/${p}`)).join('\n') + '\n')
  git(src, 'checkout', '-q', 'HEAD')
}

try {
  const thumbs = new Set()
  for (const file of DATA) for (const row of JSON.parse(readFileSync(join(src, file), 'utf8'))) if (row.缩略图) thumbs.add(row.缩略图)
  const missing = [...thumbs].filter((p) => !existsSync(join(src, p)))
  if (missing.length) throw new Error(`${missing.length} thumbnails listed in the data are missing upstream, e.g. ${missing.slice(0, 3).join(', ')}`)

  rmSync(dest, { recursive: true, force: true })
  for (const p of [...DATA, ...NOTES, ...thumbs]) {
    if (!existsSync(join(src, p))) continue
    mkdirSync(dirname(join(dest, p)), { recursive: true })
    cpSync(join(src, p), join(dest, p))
  }
  writeFileSync(join(dest, '.upstream-sha'), git(src, 'rev-parse', 'HEAD') + '\n')

  const walk = (d) => readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))
  const files = walk(dest)
  const bytes = files.reduce((n, f) => n + statSync(f).size, 0)
  console.log(`gallery/: ${files.length} files, ${(bytes / 1e6).toFixed(1)} MB, upstream ${readFileSync(join(dest, '.upstream-sha'), 'utf8').trim()} (${relative(process.cwd(), dest)})`)
} finally {
  if (temp) rmSync(temp, { recursive: true, force: true })
}
