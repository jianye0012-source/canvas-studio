import { parseSkill, PRIMARY, type Draft, type SkillFile } from './skills'

export type Segment = { kind: 'text'; text: string } | { kind: 'draft'; draft: Draft } | { kind: 'pending' }

const BLOCK = /^~~~skill[^\n]*\n([\s\S]*?)\n~~~[ \t]*$/gm
const FILE = /^=== (.+?) ===[ \t]*$/m

const safePath = (path: string) => {
  const p = path.trim().replace(/\\/g, '/').replace(/^\/+/, '')
  return /\.(md|markdown)$/i.test(p) && !p.split('/').some((s) => !s || s === '.' || s === '..') ? p : null
}

function parseDraft(inner: string): Draft {
  const [head, ...rest] = inner.split(FILE)
  const { meta, body } = parseSkill(head.trim())
  const files: SkillFile[] = [{ path: PRIMARY, content: body }]
  for (let i = 0; i < rest.length; i += 2) {
    const path = safePath(rest[i])
    if (path && path !== PRIMARY && !files.some((f) => f.path === path)) files.push({ path, content: rest[i + 1].trim() })
  }
  return { key: inner, meta, files }
}

export function splitDrafts(text: string): Segment[] {
  const out: Segment[] = []
  let at = 0
  for (const m of text.matchAll(BLOCK)) {
    if (m.index > at) out.push({ kind: 'text', text: text.slice(at, m.index) })
    out.push({ kind: 'draft', draft: parseDraft(m[1]) })
    at = m.index + m[0].length
  }
  const tail = text.slice(at)
  const open = tail.search(/^~~~skill/m)
  if (open < 0) out.push({ kind: 'text', text: tail })
  else out.push({ kind: 'text', text: tail.slice(0, open) }, { kind: 'pending' })
  return out.filter((s) => s.kind !== 'text' || s.text.trim())
}
