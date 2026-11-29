import { create } from 'zustand'

import { openChat, sendMessage, useBot } from '../agent/bot'
import { attach, useAgentMode } from '../agent/modes'
import { saveBlob } from '../platform/download'
import { t } from '../platform/i18n'
import { fill } from '../platform/prompt'
import { run } from '../generation/jobs'
import { defaultSettings } from '../generation/settings'
import { rightOf } from '../canvas/placement'
import { kindNode, nodeById, useReel, type NodeOf, type ReelNode } from '../canvas/store'
import handoffPrompt from './prompts/handoff.md?raw'
import selectionChat from './prompts/selection-chat.md?raw'
import selectionFile from './prompts/selection-file.md?raw'

export const useEditing = create<{ id: string | null }>(() => ({ id: null }))

export const useHandoffError = create<{ id: string | null; text: string }>(() => ({ id: null, text: '' }))

export interface Section { name: string; body: string }

export type SectionKind = 'outline' | 'character' | 'location' | 'prop' | 'episode'

export type Handoff = 'character' | 'location' | 'prop' | 'omni'

const KINDS: [SectionKind, RegExp][] = [
  ['episode', /episode|^ep\.?\s*\d|chapter|第.+[集章回]/i],
  ['outline', /outline|synopsis|logline|大纲|梗概|故事线/i],
  ['character', /character|cast|人物|角色/i],
  ['location', /location|setting|scene|场景|地点/i],
  ['prop', /prop|道具/i],
]

export const kindOf = (name: string): SectionKind => KINDS.find(([, re]) => re.test(name))?.[0] ?? 'episode'

export const isScreenplay = (n: ReelNode) => n.type === 'script' && !n.data.script && !!n.data.text.trim()

export function parse(doc: string): Section[] {
  const list: Section[] = []
  let lines: string[] = []
  let name = ''
  const flush = () => { if (name || lines.some((l) => l.trim())) list.push({ name, body: lines.join('\n') }) }
  for (const line of doc.split('\n')) {
    const h = /^#\s+(.*)$/.exec(line)
    if (!h) { lines.push(line); continue }
    flush()
    name = h[1].trim()
    lines = []
  }
  flush()
  return list
}

const sectionText = (s: Section) => (s.name ? (s.body ? `# ${s.name}\n${s.body}` : `# ${s.name}`) : s.body)

const join = (list: Section[]) => list.map(sectionText).join('\n')

const ORDER: SectionKind[] = ['outline', 'character', 'location', 'prop', 'episode']

const rank = (name: string) => (name ? ORDER.indexOf(kindOf(name)) : -1)

export function setSection(doc: string, name: string, body: string | undefined, after?: string): string {
  const list = parse(doc)
  if (body === undefined) return join(list.filter((s) => s.name !== name))
  if (list.some((s) => s.name === name)) return join(list.map((s) => (s.name === name ? { name, body } : s)))
  const named = after === undefined ? -1 : list.findIndex((s) => s.name === after)
  const at = named >= 0 ? named : list.reduce((k, s, i) => (rank(s.name) <= rank(name) ? i : k), -1)
  return join([...list.slice(0, at + 1), { name, body }, ...list.slice(at + 1)])
}

export const headings = (body: string) => body.split('\n').filter((l) => /^#{2,3}\s+/.test(l)).map((l) => l.replace(/^#+\s+/, '').trim())

export interface Change { name: string; before?: string; after?: string }

function changes(base: string, doc: string): Change[] {
  const a = parse(base)
  const b = parse(doc)
  const norm = (s?: string) => s?.trim().split('\n').map((l) => l.trimEnd()).join('\n')
  const out: Change[] = b.filter((s) => norm(a.find((x) => x.name === s.name)?.body) !== norm(s.body)).map((s) => ({ name: s.name, before: a.find((x) => x.name === s.name)?.body, after: s.body }))
  return [...out, ...a.filter((s) => !b.some((x) => x.name === s.name)).map((s) => ({ name: s.name, before: s.body }))]
}

export interface DiffLine { kind: 'same' | 'add' | 'del'; text: string }

export function diffLines(before: string, after: string): DiffLine[] {
  const [a, b] = [before, after].map((s) => (s.trim() ? s.trim().split('\n') : []))
  const eq = (i: number, j: number) => a[i].trimEnd() === b[j].trimEnd()
  const lcs = Array.from({ length: a.length + 1 }, () => Array.from({ length: b.length + 1 }, () => 0))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) lcs[i][j] = eq(i, j) ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1])
  const out: DiffLine[] = []
  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && eq(i, j)) { out.push({ kind: 'same', text: b[j] }); i++; j++ }
    else if (i < a.length && (j === b.length || lcs[i + 1][j] >= lcs[i][j + 1])) out.push({ kind: 'del', text: a[i++] })
    else out.push({ kind: 'add', text: b[j++] })
  }
  return out
}

export const hunks = (lines: DiffLine[]) => lines.filter((l, i) => l.kind !== 'same' && (lines[i - 1]?.kind ?? 'same') === 'same').length

export interface Block { hunk: number; lines: DiffLine[] }

function blocks(lines: DiffLine[]): Block[] {
  const out: Block[] = []
  let n = -1
  lines.forEach((l, i) => {
    const hunk = l.kind === 'same' ? -1 : (lines[i - 1]?.kind ?? 'same') === 'same' ? ++n : n
    const last = out[out.length - 1]
    if (last?.hunk === hunk) last.lines.push(l)
    else out.push({ hunk, lines: [l] })
  })
  return out
}

const side = (list: Block[], after: (b: Block) => boolean, edit?: [number, string]) =>
  list.flatMap((b, i) => (edit?.[0] === i ? [edit[1]] : b.lines.filter((l) => l.kind === 'same' || (l.kind === 'add') === after(b)).map((l) => l.text))).join('\n')

const sectionChange = (node: NodeOf<'script'>, name: string) => changes(node.data.accepted ?? node.data.text, node.data.text).find((c) => c.name === name)

export const changeBlocks = (c: Change) => blocks(diffLines(c.before ?? '', c.after ?? ''))

export function reviewHunk(id: string, name: string, hunk: number, accept: boolean) {
  const node = kindNode(id, 'script')
  const change = node && sectionChange(node, name)
  if (!change) return
  if (change.before === undefined || change.after === undefined) return review(id, name, accept)
  const body = side(changeBlocks(change), (b) => (b.hunk === hunk) === accept)
  const { text, accepted = text } = node.data
  useReel.getState().patch(id, accept ? { accepted: setSection(accepted, name, body) } : { text: setSection(text, name, body) })
}

export function editRun(id: string, name: string, run: number, md: string) {
  const node = kindNode(id, 'script')
  const change = node && sectionChange(node, name)
  if (!change) return
  const list = changeBlocks(change)
  const { text, accepted = text } = node.data
  useReel.getState().patch(id, { text: setSection(text, name, side(list, () => true, [run, md])), accepted: setSection(accepted, name, side(list, () => false, [run, md])) })
}

export function askAbout(node: NodeOf<'script'>, section: string, quote: string, instruction: string) {
  return sendMessage(instruction, [], fill(selectionChat, { node: node.id, name: node.data.name, section, quote }))
}

export function quoteToChat(node: NodeOf<'script'>, section: string, quote: string, instruction: string) {
  attach({ id: '', name: `${node.data.name} · ${section}`, kind: 'file', text: fill(selectionFile, { node: node.id, name: node.data.name, section, quote }) })
  const { draft } = useBot.getState()
  useBot.setState({ open: true, draft: [draft.trim(), instruction].filter(Boolean).join(' ') })
}

export const pending = (node: NodeOf<'script'>) => (node.data.accepted !== undefined && node.data.accepted !== node.data.text ? changes(node.data.accepted, node.data.text) : [])

export function review(id: string, name: string | null, accept: boolean) {
  const node = kindNode(id, 'script')
  if (!node) return
  const base = node.data.accepted ?? node.data.text
  const { patch } = useReel.getState()
  if (name === null) return patch(id, accept ? { accepted: node.data.text } : { text: base })
  const change = changes(base, node.data.text).find((c) => c.name === name)
  if (!change) return
  patch(id, accept ? { accepted: setSection(base, name, change.after) } : { text: setSection(node.data.text, name, change.before) })
}

export function editSection(id: string, name: string, body: string) {
  const node = kindNode(id, 'script')
  if (!node) return
  useReel.getState().patch(id, { text: setSection(node.data.text, name, body), accepted: setSection(node.data.accepted ?? node.data.text, name, body) })
}

const CAST = [['character', 'characters', 'c'], ['location', 'scenes', 's'], ['prop', 'props', 'p']] as const

function castOf(list: Section[]) {
  return Object.fromEntries(CAST.map(([kind, key, prefix]) => [key, list.filter((s) => s.name && kindOf(s.name) === kind)
    .flatMap((s) => s.body.split(/^##\s+/m).slice(1))
    .map((entry, i) => {
      const [name, ...rest] = entry.split('\n')
      return { id: `${prefix}${i + 1}`, name: name.trim(), description: rest.join(' ').replace(/\s+/g, ' ').trim() }
    })]))
}

export function storyboard(node: NodeOf<'script'>, name: string) {
  const list = parse(node.data.text)
  const episode = list.find((s) => s.name === name)
  if (!episode) return
  const { addNode, link } = useReel.getState()
  const text = addNode('text', rightOf(node), { name: episode.name, text: sectionText(episode) })
  link(node.id, text)
  const id = addNode('script', rightOf(nodeById(text)!), {
    name: `${node.data.name} · ${episode.name}`,
    prompt: t('shots.storyPrompt'),
    cast: JSON.stringify(castOf(list)),
    settings: { ...defaultSettings('script'), preset: node.data.settings.preset },
  })
  link(text, id)
  void run(id)
}

/** Starts a new chat for the screenplay with the request in the composer and the screenplay attached, for the user to send. */
export async function handoff(node: NodeOf<'script'>, kind: Handoff) {
  const sections = parse(node.data.text).filter((s) => s.name).map((s) => `${s.name} (${kindOf(s.name)})`)
  const context = fill(handoffPrompt, { node: node.id, name: node.data.name, sections: sections.join('; ') })
  try {
    await openChat(null)
  } catch (e) {
    useHandoffError.setState({ id: node.id, text: e instanceof Error ? e.message : String(e) })
    return
  }
  useAgentMode.setState({ mode: 'omni', attached: [] })
  attach({ id: '', name: node.data.name, kind: 'file', text: context })
  useBot.setState({ open: true, draft: t(`screenplay.handoff.${kind}`) })
  setTimeout(() => document.querySelector<HTMLTextAreaElement>('.cr-agent .cr-gen-prompt')?.focus())
}

export function downloadScreenplay(node: NodeOf<'script'>) {
  saveBlob(new Blob([node.data.text], { type: 'text/markdown' }), `${node.data.name}.md`)
}
