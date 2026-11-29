import { create } from 'zustand'

import { call, send } from '../platform/gateway/api'
import { readPref, writePref } from '../platform/gateway/userStore'
import { lang } from '../platform/i18n'
import { shortId } from '../platform/id'

export interface SkillFile { path: string; content: string }
export interface Skill { ref: string; id: string; builtin: boolean; folder: boolean; meta: Record<string, string>; body: string; files: SkillFile[] }

export const PRIMARY = 'SKILL.md'
export const LIMITS = { name: 24, description: 200, content: 20000, use_scenario: 200, how_to_use: 200, output: 200 }
export const MAX_FILES = 50
export const MAX_BYTES = 1048576
export const TYPES = ['image', 'video', 'audio', 'text'] as const
export type SkillType = (typeof TYPES)[number]
export const CATEGORIES = ['film', 'ads', 'drama', 'anime', 'mv', 'social', 'general'] as const

export interface SkillForm { name: string; description: string; use_scenario: string; how_to_use: string; output: string; type: SkillType }

const SKILLS = '/comfyreel/skills'
const FAVORITES = 'skill-favorites'
const FILES = import.meta.glob<string>('../../skills/*.md', { eager: true, query: '?raw', import: 'default' })

const unescape = (v: string) => v.replace(/\\(\\|n)/g, (_, c) => (c === 'n' ? '\n' : '\\'))
const escape = (v: string) => v.trim().replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n')

export function parseSkill(text: string): { meta: Record<string, string>; body: string } {
  const meta: Record<string, string> = {}
  const head = text.startsWith('---') ? text.indexOf('\n---', 3) : -1
  if (head < 0) return { meta, body: text.trim() }
  for (const line of text.slice(3, head).split('\n')) {
    const colon = line.indexOf(':')
    if (colon > 0) meta[line.slice(0, colon).trim()] = unescape(line.slice(colon + 1).trim())
  }
  return { meta, body: text.slice(text.indexOf('\n', head + 1) + 1).trim() }
}

function skillText(meta: Record<string, string>, body: string) {
  const head = Object.entries(meta).filter(([, v]) => v.trim()).map(([k, v]) => `${k}: ${escape(v)}`)
  return `---\n${head.join('\n')}\n---\n\n${body.trim()}\n`
}

export const BUILTIN: Skill[] = Object.entries(FILES).map(([path, text]) => {
  const id = path.split('/').pop()!.replace('.md', '')
  return { ref: `builtin:${id}`, id, builtin: true, folder: false, files: [], ...parseSkill(text) }
})

export const field = (s: Skill, key: string) => (lang === 'zh' && s.meta[`${key}_zh`]) || s.meta[key] || ''
export const skillName = (s: Skill) => field(s, 'name') || s.id
export const skillDesc = (s: Skill) => field(s, 'description')
export const skillType = (s: Skill): SkillType => (TYPES as readonly string[]).includes(s.meta.type) ? s.meta.type as SkillType : 'image'
export const skillFiles = (s: Skill): SkillFile[] => [{ path: PRIMARY, content: s.body }, ...s.files]

export const formOf = (s: Skill | null): SkillForm => ({
  name: s ? skillName(s) : '',
  description: s ? skillDesc(s) : '',
  use_scenario: s ? field(s, 'use_scenario') : '',
  how_to_use: s ? field(s, 'how_to_use') : '',
  output: s ? field(s, 'output') : '',
  type: s ? skillType(s) : 'image',
})

export const metaForm = (meta: Record<string, string>): SkillForm => ({
  name: (meta.name ?? '').slice(0, LIMITS.name),
  description: (meta.description ?? '').slice(0, LIMITS.description),
  use_scenario: meta.use_scenario ?? '',
  how_to_use: meta.how_to_use ?? '',
  output: meta.output ?? '',
  type: (TYPES as readonly string[]).includes(meta.type) ? meta.type as SkillType : 'image',
})

export interface Draft { key: string; meta: Record<string, string>; files: SkillFile[] }
export interface EditTarget { skill: Skill | null; copy?: boolean; draft?: Draft }

interface SkillState { mine: Skill[]; favorites: string[]; saved: Record<string, string>; picked: string | null; library: boolean; detail: string | null; editing: EditTarget | null; intake: boolean }

export const useSkills = create<SkillState>(() => ({ mine: [], favorites: [], saved: {}, picked: null, library: false, detail: null, editing: null, intake: false }))

const allSkills = () => [...BUILTIN, ...useSkills.getState().mine]

export const findSkill = (ref: string) => allSkills().find((s) => s.ref === ref)

interface StoredSkill { id: string; folder: boolean; files: Record<string, string> }

export async function loadSkills() {
  const stored = (await call<{ skills: StoredSkill[] }>(SKILLS))?.skills ?? []
  const mine = stored.map(({ id, folder, files }): Skill => ({
    ref: `user:${id}`, id, builtin: false, folder,
    files: folder ? Object.entries(files).filter(([path]) => path !== PRIMARY).map(([path, content]) => ({ path, content })) : [],
    ...parseSkill(files[PRIMARY] ?? ''),
  }))
  useSkills.setState({ mine, favorites: await readPref<string[]>(FAVORITES, []) })
}

export async function toggleSkillFavorite(ref: string) {
  const { favorites } = useSkills.getState()
  const next = favorites.includes(ref) ? favorites.filter((r) => r !== ref) : [...favorites, ref]
  useSkills.setState({ favorites: next })
  await writePref(FAVORITES, next)
}

export const ROLE = 'director-role'

export const isRole = (s: Skill) => s.meta.kind === ROLE
export const isHidden = (s: Skill) => !!s.meta.kind

/** A readable slash-command id from the skill's name (letters of any script), numbered when taken. */
export function newKey(name: string) {
  const slug = name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 40)
  if (!slug) return shortId()
  const taken = new Set(useSkills.getState().mine.map((s) => s.id))
  for (let i = 1; ; i++) if (!taken.has(i === 1 ? slug : `${slug}-${i}`)) return i === 1 ? slug : `${slug}-${i}`
}

async function store(id: string, folder: boolean, files: Record<string, string>) {
  await call(`${SKILLS}/${encodeURIComponent(id)}`, send('PUT', { folder, files }))
}

export async function saveSkill(id: string | null, name: string, description: string, body: string, kind = ''): Promise<string> {
  const key = id ?? newKey(name)
  const prev = id ? useSkills.getState().mine.find((s) => s.id === id) : undefined
  const extra = prev?.folder ? Object.fromEntries(prev.files.map((f) => [f.path, f.content])) : {}
  await store(key, !!prev?.folder, { [PRIMARY]: skillText({ name, description, kind }, body), ...extra })
  await loadSkills()
  return `user:${key}`
}

export async function saveSkillFolder(id: string | null, form: SkillForm, files: SkillFile[]): Promise<string> {
  const key = id ?? newKey(form.name)
  const prev = id ? useSkills.getState().mine.find((s) => s.id === id) : undefined
  await store(key, true, Object.fromEntries(files.map((f) => [f.path, f.path === PRIMARY ? skillText({ ...prev?.meta, ...form }, f.content) : f.content])))
  await loadSkills()
  return `user:${key}`
}

export async function deleteSkill(id: string) {
  await call(`${SKILLS}/${encodeURIComponent(id)}`, { method: 'DELETE' })
  if (useSkills.getState().picked === `user:${id}`) useSkills.setState({ picked: null })
  if (useSkills.getState().favorites.includes(`user:${id}`)) await toggleSkillFavorite(`user:${id}`)
  await loadSkills()
}
