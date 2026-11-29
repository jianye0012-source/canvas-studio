import { ATTR_KEYS, ATTRS, type Attr, type Attrs } from '../library/characterAttrs'
import { extractJson } from '../director3d/import/parse'
import { t } from '../platform/i18n'
import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import parse from './prompts/parse.md?raw'

export interface Profile { name?: string; attrs: Attrs; prompt: string }

const FIELDS: Record<Attr, string> = { gender: 'gender', age: 'age_stage', region: 'region', era: 'era', build: 'build', hair: 'hair_color' }

const SYSTEM = fill(parse, { fields: ATTR_KEYS.map((k) => `${FIELDS[k]}: one of ${Object.keys(ATTRS[k]).join('|')}`).join(';\n') })

const pick = (k: Attr, v: unknown) => (typeof v === 'string' && v in ATTRS[k] ? v : undefined)

export async function parseProfile(text: string, image?: string): Promise<Profile> {
  const reply = await ask(text.trim() || 'Create the character shown in the image.', SYSTEM, image ? [image] : [])
  const raw = extractJson(reply)
  const prompt = raw?.generation_prompt
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error(t('p4s.parseFailed'))
  const attrs = Object.fromEntries(ATTR_KEYS.map((k) => [k, pick(k, raw![FIELDS[k]])]).filter(([, v]) => v)) as Attrs
  const name = typeof raw!.display_name === 'string' ? raw!.display_name.trim() : ''
  return { name: name || undefined, attrs, prompt: prompt.trim() }
}
