import { assetGroups, dialogueOf, findAsset, parseLines, parseRefs, parseVideoRef, remapShot, type DialogueLine, type EntityRef, type VideoReference } from './entityRefs'
import { shortId } from '../platform/id'
import { t } from '../platform/i18n'
import { fill } from '../platform/prompt'
import type { SubjectLink } from '../library/library'
import { rightOf } from '../canvas/placement'
import { presetBrief, presetOf } from './scriptPresets'
import storyboard from './prompts/storyboard.md?raw'
import storyboardGuide from './prompts/storyboard-guide.md?raw'
import { currentOutput, isKind, isMedia, kindNode, upstream, useReel, type NodeOf, type ReelNode } from '../canvas/store'
import { assetSettings, assetSetup } from './assetSetup'
import { toolPrompt } from '../generation/toolPrompts'

export type AssetKind = 'character' | 'scene' | 'prop'

export interface Voice { voice?: string; voiceRef?: string }

export interface Asset extends Voice { id: string; name: string; description: string }

export interface Shot {
  id?: string
  number: number
  duration: number
  plot: string
  shotSize: string
  camera: string
  lighting: string
  emotion: string
  dialogue: string
  audio: string
  characters: string[]
  scenes?: string[]
  props?: string[]
  imagePrompt: string
  videoPrompt: string
  composed?: string
  color?: string
  plotRefs?: EntityRef[]
  imageRefs?: EntityRef[]
  videoRefs?: EntityRef[]
  lines?: DialogueLine[]
  voiceover?: string
  videoReference?: VideoReference
}

export interface ShotFilter { field: string; op: 'contains' | 'equals' | 'gt' | 'lt'; value: string }

export interface Script {
  title: string
  style: string
  characters: Asset[]
  scenes: Asset[]
  props?: Asset[]
  shots: Shot[]
  stage?: number
  ratio?: string
  table?: { hidden?: string[]; filters?: ShotFilter[] }
}

export const SHOT_MIN = 5
export const SHOT_MAX = 15

export const STORYBOARD_GUIDE = fill(storyboardGuide)

export function scriptSystem(id?: string) {
  const system = fill(storyboard, { guide: fill(toolPrompt('script.storyboard', STORYBOARD_GUIDE), { min: SHOT_MIN, max: SHOT_MAX }) })
  const p = presetOf(id)
  return p ? `${system}\n\n${presetBrief(p)}` : system
}

export const SHOT_SIZES: [string, string][] = [
  ['extreme wide', '大远景'], ['wide', '远景'], ['full', '全景'], ['medium wide', '中远景'], ['medium', '中景'], ['medium close-up', '中近景'],
  ['close shot', '近景'], ['close-up', '特写'], ['extreme close-up', '大特写'], ['head and shoulders', '头肩景'], ['half body', '半身景'], ['full body', '全身景'],
]

export const CAMERA_TIPS: [string, string][] = [['push in', '推'], ['pull out', '拉'], ['pan', '摇'], ['tracking', '跟'], ['high angle', '俯'], ['low angle', '仰']]

const CJK = /[぀-ヿ㐀-鿿]/

export const isChinese = (script: Script) => CJK.test(script.title + script.shots.map((s) => s.plot).join(''))

export const localized = (pairs: [string, string][], script: Script) => pairs.map(([en, zh]) => (isChinese(script) ? zh : en))

const MEDIUM = 4

function likeness(a: string, b: string): number {
  if (a === b) return 1
  if (a.includes(b)) return 0.9
  if (b.includes(a)) return 0.85
  const chars = Array.from(a)
  const other = new Set(Array.from(b))
  return chars.filter((c) => other.has(c)).length / Math.max(chars.length, other.size)
}

function sizeLabel(raw: string, zh: boolean): string {
  const text = raw.trim()
  const key = text.toLowerCase().replace(/[_-]/g, ' ').replace(/\s*shot$/, '').replace(/close up/, 'close-up').replace(/long/, 'wide').trim()
  let best = MEDIUM
  let score = 0
  SHOT_SIZES.forEach(([en, cn], i) => {
    const s = Math.max(likeness(key, en), likeness(text, cn), key === 'close' && en === 'close shot' ? 1 : 0)
    if (s > score) [best, score] = [i, s]
  })
  return SHOT_SIZES[text && score >= 0.6 ? best : MEDIUM][zh ? 1 : 0]
}

export const clampDuration = (v: number) => Math.min(SHOT_MAX, Math.max(SHOT_MIN, Math.round(v) || SHOT_MIN))

export const shotKey = (s: Shot) => s.id ?? String(s.number)

export const pickShots = (shots: Shot[], refs: unknown[]) => refs.map((v) => {
  const shot = shots.find((s) => shotKey(s) === String(v) || s.number === Number(v))
  if (!shot) throw new Error(`no shot ${JSON.stringify(v)}; use shot numbers or keys from the script: ${shots.map((s) => s.number).join(', ')}`)
  return shot
})

const newShotId = () => `s${shortId()}`

export const blankShot = (number: number): Shot => ({
  id: newShotId(), number, duration: 5,
  plot: '', shotSize: '', camera: '', lighting: '', emotion: '', dialogue: '', audio: '',
  characters: [], scenes: [], props: [], imagePrompt: '', videoPrompt: '',
})

export const blankScript = (): Script => ({ title: '', style: '', characters: [], scenes: [], props: [], shots: [blankShot(1)], stage: 0 })

export function signature(s: Shot): string {
  const extra = [s.plotRefs, s.lines, s.voiceover, s.videoReference].filter((v) => v !== undefined)
  const text = JSON.stringify([s.duration, s.plot, s.shotSize, s.camera, s.lighting, s.emotion, s.dialogue, s.audio, s.characters, s.scenes ?? [], s.props ?? [], ...extra])
  let h = 5381
  for (let i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) | 0
  return (h >>> 0).toString(36)
}

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v as number | boolean))

const refs = (v: unknown) => (Array.isArray(v) ? v : v ? [v] : []).map((c: any) => str(typeof c === 'object' ? c.id ?? c.name ?? c.character_name : c)).filter(Boolean)

function assets(list: unknown, prefix: string): Asset[] {
  return Array.isArray(list) ? list.map((a, i) => ({ id: str(a?.id) || `${prefix}${i + 1}`, name: str(a?.name), description: str(a?.description) })) : []
}

function cited(shots: Shot[]) {
  const ids = new Set(shots.flatMap((s) => [
    ...s.characters,
    ...(s.scenes ?? []),
    ...(s.props ?? []),
    ...[...(s.plotRefs ?? []), ...(s.lines ?? []).flatMap((l) => l.refs ?? [])].map((r) => r.asset),
    ...(s.lines ?? []).flatMap((l) => (l.speaker ? [l.speaker] : [])),
  ]))
  return (a: Asset) => {
    const name = a.name.trim()
    return ids.has(a.id) || ids.has(name) || (name.length > 1 && shots.filter((s) => s.dialogue.includes(name)).length >= 2)
  }
}

const cutOff = (text: string) => text.split('{').length > text.split('}').length

export function scriptError(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e)
  return /output token/i.test(text) ? t('script.tooLong') : text
}

function scriptJson(text: string) {
  try {
    return JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  } catch (e) {
    throw cutOff(text) ? new Error(t('script.tooLong')) : e
  }
}

export function parseScript(text: string): Script {
  const script = scriptFrom(scriptJson(text))
  const keep = cited(script.shots)
  return { ...script, characters: script.characters.filter(keep), scenes: script.scenes.filter(keep), props: script.props?.filter(keep) }
}

export function scriptFrom(raw: any): Script {
  const shots: Shot[] = (Array.isArray(raw.shots) ? raw.shots : []).map((r: any, i: number) => ({
    id: newShotId(),
    number: i + 1,
    duration: Math.max(0, Math.round(Number(r.duration_seconds ?? r.duration))) || SHOT_MIN,
    plot: str(r.plot_description ?? r.plot),
    shotSize: str(r.shot_size ?? r.cinematics?.shot_size),
    camera: str(r.camera_movement ?? r.camera ?? r.cinematics?.camera_movement),
    lighting: str(r.lighting ?? r.cinematics?.lighting),
    emotion: str(r.emotion),
    dialogue: str(r.dialogue),
    audio: str(r.audio ?? r.audio_effects),
    characters: refs(r.characters),
    scenes: refs(r.scenes ?? r.scene),
    props: refs(r.props),
    imagePrompt: str(r.image_prompt ?? r.final_image_prompt),
    videoPrompt: str(r.video_prompt ?? r.final_video_prompt),
    plotRefs: parseRefs(r.plot_description_entity_refs),
    imageRefs: parseRefs(r.final_image_prompt_entity_refs),
    videoRefs: parseRefs(r.final_video_prompt_entity_refs),
    lines: parseLines(r.dialogue_lines),
    voiceover: r.voiceover == null ? undefined : str(r.voiceover),
    videoReference: parseVideoRef(r),
  }))
  if (!shots.length) throw new Error(t('script.noShots'))
  const script: Script = {
    title: str(raw.title ?? raw.meta?.title),
    style: str(raw.visual_style ?? raw.style ?? raw.meta?.visual_style),
    characters: assets(raw.characters ?? raw.assets?.characters, 'c'),
    scenes: assets(raw.scenes ?? raw.assets?.scenes, 's'),
    props: assets(raw.props ?? raw.assets?.props, 'p'),
    shots,
    stage: 0,
  }
  const zh = isChinese(script)
  script.shots = shots.map((s) => {
    const shot = { ...s, shotSize: sizeLabel(s.shotSize, zh), ...(s.lines && !s.dialogue ? { dialogue: dialogueOf(script, s.lines, zh).dialogue } : {}) }
    return shot.imagePrompt ? { ...shot, composed: signature(shot) } : shot
  })
  return script
}

export const scriptRatio = (script: Script) => script.ratio ?? '16:9'

const BOUND = /^(.+):(shot|video|voice)([^#]+)(#\d+)?$/

export function boundShot(ref = ''): { script: string; kind: 'shot' | 'video' | 'voice'; key: string } | null {
  const m = BOUND.exec(ref)
  return m && { script: m[1], kind: m[2] as 'shot' | 'video' | 'voice', key: m[3] }
}

const BOUND_NAMES = { shot: 'sp.shotName', video: 'sp.videoName', voice: 'script.voiceName' }

export function renameBound(scriptId: string, before: Shot[], after: Shot[]) {
  const { nodes, patch } = useReel.getState()
  for (const n of nodes) {
    const b = boundShot(n.data.scriptRef)
    if (b?.script !== scriptId) continue
    const was = before.find((s) => shotKey(s) === b.key)
    const now = after.find((s) => shotKey(s) === b.key)
    if (was && now && was.number !== now.number && n.data.name === t(BOUND_NAMES[b.kind], was.number)) patch(n.id, { name: t(BOUND_NAMES[b.kind], now.number) })
  }
}

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

const LISTS = { character: 'characters', scene: 'scenes', prop: 'props' } as const

function bindNamed(node: NodeOf<'script'>, script: Script) {
  const { nodes, patch } = useReel.getState()
  for (const [kind, list] of assetGroups(script)) {
    for (const a of list) {
      const named = !assetNode(node.id, a.id) && nodes.find((n): n is NodeOf<'image'> => isKind(n, 'image') && !!currentOutput(n) && sameName(n.data.name, a.name))
      if (!named) continue
      if (named.data.scriptRef) placeAssetNode(node, kind, a, [currentOutput(named)!], named.data.subject)
      else patch(named.id, { scriptRef: assetRef(node.id, a.id) })
    }
  }
}

function castLinked(node: NodeOf<'script'>, script: Script): Script {
  bindNamed(node, script)
  const { patch } = useReel.getState()
  const out = { ...script }
  for (const n of upstream(node.id)) {
    const link = isMedia(n) ? n.data.subject : undefined
    if (!link || n.data.scriptRef || !currentOutput(n)) continue
    const kind = link.kind in LISTS ? link.kind as AssetKind : 'character'
    const a: Asset = { id: `${kind[0]}${shortId()}`, name: n.data.name, description: n.data.prompt }
    out[LISTS[kind]] = [...(out[LISTS[kind]] ?? []), a]
    patch(n.id, { scriptRef: assetRef(node.id, a.id) })
  }
  return out
}

function keptAssets(prev: Script, next: Script): Script {
  const out = { ...next }
  const ids: Record<AssetKind, Map<string, string>> = { character: new Map(), scene: new Map(), prop: new Map() }
  for (const [kind, list] of assetGroups(next)) {
    const old = prev[LISTS[kind]] ?? []
    const taken = new Set<string>()
    out[LISTS[kind]] = list.map((a) => {
      const was = old.find((o) => !taken.has(o.id) && sameName(o.name, a.name))
      const id = was?.id ?? (taken.has(a.id) || old.some((o) => o.id === a.id) ? `${kind[0]}${shortId()}` : a.id)
      taken.add(id)
      ids[kind].set(a.id, id)
      return was ? { ...a, id, voice: was.voice, voiceRef: was.voiceRef } : { ...a, id }
    })
  }
  const remap = (kind: AssetKind, refs: string[] = []) => refs.map((r) => ids[kind].get(r) ?? r)
  const all = new Map([...ids.character, ...ids.scene, ...ids.prop])
  out.shots = next.shots.map((s) => remapShot({ ...s, characters: remap('character', s.characters), scenes: remap('scene', s.scenes), props: remap('prop', s.props) }, all))
  return out
}

export function regenerated(node: NodeOf<'script'>, text: string): Script {
  const prev = node.data.script
  const parsed = { ...parseScript(text), ratio: prev?.ratio ?? presetOf(node.data.settings.preset)?.ratio, table: prev?.table }
  if (!prev) return castLinked(node, parsed)
  const next = keptAssets(prev, parsed)
  const free = [...prev.shots]
  const shots = next.shots.map((s) => {
    const i = free.findIndex((p) => signature(p) === signature(s))
    return i < 0 ? s : { ...s, id: free.splice(i, 1)[0].id }
  })
  const keys = new Set(shots.map(shotKey))
  const lost = new Set(assetGroups(prev).flatMap(([, list]) => list.map((a) => assetRef(node.id, a.id))))
  assetGroups(next).forEach(([, list]) => list.forEach((a) => lost.delete(assetRef(node.id, a.id))))
  const { nodes, patch } = useReel.getState()
  for (const n of nodes) {
    const b = boundShot(n.data.scriptRef)
    if ((b?.script === node.id && !keys.has(b.key)) || lost.has(n.data.scriptRef ?? '')) patch(n.id, { scriptRef: undefined })
  }
  return castLinked(node, { ...next, shots })
}

export const assetRef = (scriptId: string, assetId: string) => `${scriptId}:${assetId}`

export function assetNode(scriptId: string, assetId: string): ReelNode | undefined {
  return useReel.getState().nodes.find((n) => n.data.scriptRef === assetRef(scriptId, assetId))
}

export function shotAssets(script: Script, shot: Shot): Asset[] {
  return [...shot.characters, ...(shot.scenes ?? []), ...(shot.props ?? [])].map((r) => findAsset(script, r)).filter((a): a is Asset => !!a)
}

export const COL = 40

export const groupLabel = (node: NodeOf<'script'>) => node.data.script?.title || node.data.name

export const scriptOf = (id: string) => kindNode(id, 'script')?.data.script

export const SHEETS: Record<AssetKind, string> = {
  character: 'Professional character design sheet, landscape composition, pure white background, neutral studio lighting, flat even light. ' +
    'Layout: front half-body close-up + full-body front view in the center + left side view + back view. ' +
    'Empty hands, neutral expression, no props, no other characters, no background. ' +
    'Face, hair, body and clothing stay identical in every view. No text, watermark or labels.',
  scene: 'Professional environment design sheet, landscape composition, ' +
    'a clean 2 by 2 grid of four 16:9 wide establishing views of the same place: ' +
    '1 front view on the center line, 2 from the front left at 45 degrees, 3 from the front right at 45 degrees, 4 from the far end looking back. ' +
    'Same time of day, weather, light and layout in all four views. No people, no text, watermark or borders.',
  prop: 'Realistic multi-view prop sheet, landscape composition, a clean 2 by 3 grid of six orthographic views: front, back, left, right, top and bottom. ' +
    'Pure white background, product studio lighting, identical material, colour and proportions in every view. ' +
    'No people, hands or other objects, no text, watermark or logo.',
}

export function assetPrompt(kind: AssetKind, a: Asset, style: string): string {
  return [`${a.name}: ${a.description}`, toolPrompt(`script.sheet.${kind}`, SHEETS[kind]), style && `[Visual style: ${style}]`].filter(Boolean).join(' ')
}

function placeAssetNode(node: NodeOf<'script'>, kind: AssetKind, a: Asset, outputs: string[] = [], subject?: SubjectLink): string {
  const { addNode, link } = useReel.getState()
  const setup = assetSetup()
  const id = addNode('image', rightOf(node), {
    name: a.name,
    prompt: assetPrompt(kind, a, node.data.script?.style ?? ''),
    scriptRef: assetRef(node.id, a.id),
    settings: assetSettings(setup),
    model: setup.model,
    outputs,
    subject,
  })
  link(node.id, id)
  return id
}

export const shotNode = (nodes: ReelNode[], scriptId: string, shot: Shot, kind: 'shot' | 'video' | 'voice' = 'shot') => nodes
  .filter((n) => n.data.scriptRef === `${scriptId}:${kind}${shotKey(shot)}`)
  .pop()

const SPEAKER = /(^|[\s"“”「」。！？.!?])((?:[A-Z][A-Za-z'-]*(?: [A-Z][A-Za-z'-]*){0,2}|[㐀-鿿]{1,6})(?: ?[·・] ?(?:[A-Za-z][A-Za-z'-]*(?: [A-Za-z][A-Za-z'-]*)?|[㐀-鿿]{1,6}))?)(\s*[（(][^）)]*[）)])?\s*[:：]\s*/g

export function spokenLines(dialogue: string): { speaker: string; text: string }[] {
  const out: { speaker: string; text: string }[] = []
  let speaker = ''
  let from = 0
  const push = (end: number) => {
    const text = dialogue.slice(from, end).trim()
    if (text) out.push({ speaker, text })
  }
  for (const m of dialogue.matchAll(SPEAKER)) {
    push(m.index + m[1].length)
    speaker = m[2].trim()
    from = m.index + m[0].length
  }
  push(dialogue.length)
  return out
}
