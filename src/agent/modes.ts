import { create } from 'zustand'

import { useBot, type Ref } from './bot'
import { usePrefs, type Autonomy } from './prefs'
import adaptPrompt from './prompts/adapt.md?raw'
import balancedPrompt from './prompts/autonomy-balanced.md?raw'
import highPrompt from './prompts/autonomy-high.md?raw'
import lowPrompt from './prompts/autonomy-low.md?raw'
import directingPrompt from './prompts/directing.md?raw'
import originalPrompt from './prompts/original.md?raw'
import screenplayPrompt from './prompts/screenplay.md?raw'
import { t } from '../platform/i18n'
import { fill } from '../platform/prompt'
import { presetBrief, presetOf } from '../script/scriptPresets'

export type Mode = 'omni' | 'original' | 'adapt' | 'directing'

const screenplay = fill(screenplayPrompt)

const MODE_CONTEXT: Record<Mode, string> = {
  omni: '',
  original: fill(originalPrompt, { screenplay }),
  adapt: fill(adaptPrompt, { screenplay }),
  directing: fill(directingPrompt),
}

const AUTONOMY: Record<Autonomy, string> = {
  low: fill(lowPrompt),
  balanced: fill(balancedPrompt),
  high: fill(highPrompt),
}

export const SETTER_FIELDS = ['tone', 'cast', 'setting', 'engine', 'look', 'structure'] as const
export type SetterField = typeof SETTER_FIELDS[number]
export const FIELD_MAX: Record<SetterField, number> = { tone: 2, cast: 4, setting: 2, engine: 3, look: 1, structure: 1 }

export interface ScriptSetting {
  genres: number[]
  other: string
  tone: number[]
  cast: number[]
  setting: number[]
  engine: number[]
  look: number[]
  customLook: string
  episodes: number
  structure: number[]
}

export const blankSetting = (): ScriptSetting => ({ genres: [0], other: '', tone: [], cast: [], setting: [], engine: [], look: [], customLook: '', episodes: 8, structure: [] })

const starter = (genres: number[], tone: number[], cast: number[], setting: number[], engine: number[], look: number, episodes: number): ScriptSetting =>
  ({ ...blankSetting(), genres, tone, cast, setting, engine, look: [look], episodes })

export const PRESETS: ScriptSetting[] = [
  starter([3, 6], [0], [4, 12], [0], [2, 15], 0, 10),
  starter([5, 9], [3], [12, 1], [2], [0, 7], 5, 6),
  starter([2], [1, 4], [3, 6, 7], [1], [12, 8], 4, 12),
  starter([1, 6], [9], [7, 0], [0], [13, 10], 4, 8),
  starter([11, 10], [9], [4, 13], [9], [16, 17], 8, 16),
  starter([8, 13], [8], [2, 9, 5], [5], [19, 5], 3, 10),
  starter([12], [7], [0, 10], [10], [3, 15], 11, 8),
  starter([3, 0], [5], [14, 5], [2], [18, 0], 7, 6),
]

export const options = (field: SetterField | 'genres' | 'presets' | 'loglines' | 'directions') => t(`director.opt.${field}`).split('|')

export const OTHER_GENRE = 14

export function genreLabels(s: ScriptSetting) {
  return s.genres.map((g) => (g === OTHER_GENRE && s.other.trim() ? s.other.trim() : options('genres')[g]))
}

export function fieldValue(s: ScriptSetting, field: SetterField) {
  if (field === 'look' && s.customLook.trim()) return s.customLook.trim()
  return s[field].map((i) => options(field)[i]).join(t('director.sep'))
}

export const setterSummary = (s: ScriptSetting) => [genreLabels(s).join(' + '), t('director.episodes', s.episodes)].join(' · ')

function setterContext(s: ScriptSetting) {
  const lines = [`genre: ${genreLabels(s).join(' + ')}`, `episodes: ${s.episodes}`]
  for (const f of SETTER_FIELDS) {
    const value = fieldValue(s, f)
    if (value) lines.push(`${f}: ${value}`)
  }
  return `[Script settings (fields not listed are up to you) — ${lines.join('; ')}]`
}

interface AdaptSetting { direction: number; episodes: number }

export interface Attached { id: string; name: string; kind: Ref['kind'] | 'node' | 'file'; src?: string; type?: string; text?: string }

interface DirectorState {
  mode: Mode
  setter: ScriptSetting | null
  adapt: AdaptSetting | null
  attached: Attached[]
  setterOpen: ScriptSetting | null
  preset: string | null
}

export const useAgentMode = create<DirectorState>(() => ({ mode: 'omni', setter: null, adapt: null, attached: [], setterOpen: null, preset: null }))

export function attach(item: Attached) {
  const list = useAgentMode.getState().attached
  if (!list.some((a) => a.id === item.id && a.src === item.src && a.name === item.name)) useAgentMode.setState({ attached: [...list, item] })
}

export const detach = (item: Attached) => useAgentMode.setState({ attached: useAgentMode.getState().attached.filter((a) => a !== item) })

export function openDirector(mode: Mode) {
  useAgentMode.setState({ mode })
  useBot.setState({ open: true })
}

const NAMES = '[In replies call nodes by their name; node ids are for tool calls only.]'

export function buildRequest(nodes: Attached[]): { refs: Ref[]; context: string } {
  const { mode, setter, adapt, attached, preset } = useAgentMode.getState()
  const items = [...nodes, ...attached.filter((a) => !nodes.some((n) => n.id && n.id === a.id))]
  const refs = items.flatMap((a) => (a.kind !== 'node' && a.kind !== 'file' && a.src ? [{ id: a.id, src: a.src, name: a.name, kind: a.kind }] : []))
  const lines = [MODE_CONTEXT[mode], AUTONOMY[usePrefs.getState().autonomy], NAMES]
  if (setter && mode === 'original') lines.push(setterContext(setter))
  if (adapt && mode === 'adapt') lines.push(`[Adaptation settings — direction: ${options('directions')[adapt.direction]}; episodes: ${adapt.episodes}]`)
  const format = presetOf(preset)
  if (format && (mode === 'original' || mode === 'adapt')) lines.push(presetBrief(format))
  const others = items.filter((a) => a.kind === 'node')
  if (others.length) lines.push(`[Referenced nodes: ${others.map((n) => `${n.id} (${n.type} "${n.name}")`).join(', ')}]`)
  for (const f of items.filter((a) => a.kind === 'file')) lines.push(`[Attached document "${f.name}"]\n${f.text}`)
  return { refs, context: lines.filter(Boolean).join('\n\n') }
}
