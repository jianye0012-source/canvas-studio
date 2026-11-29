import type { Asset, AssetKind, Script, Shot } from './script'

export const assetGroups = (script: Script): [AssetKind, Asset[]][] => [['character', script.characters], ['scene', script.scenes], ['prop', script.props ?? []]]

export function findAsset(script: Script, ref: string): Asset | undefined {
  return assetGroups(script).flatMap(([, list]) => list).find((a) => a.id === ref || a.name === ref)
}

export interface EntityRef { text: string; asset: string }

export interface DialogueLine { text: string; speaker?: string; kind: 'speech' | 'voiceover'; refs?: EntityRef[] }

export interface VideoReference { start: number; end: number; image: string }

const assetsOf = (script: Script) => assetGroups(script).flatMap(([, list]) => list).filter((a) => a.name.trim())

const byLength = (list: Asset[]) => [...list].sort((a, b) => b.name.trim().length - a.name.trim().length)

const ASCII = /[A-Za-z0-9]/

export const refable = (text: string) => Array.from(text).length >= (ASCII.test(text) ? 3 : 2)

export function dedupe(refs: EntityRef[]): EntityRef[] {
  const seen = new Set<string>()
  return refs.filter((r) => {
    const key = `${r.asset}\u0000${r.text}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function mentions(script: Script, text: string): EntityRef[] {
  const out: EntityRef[] = []
  const taken: [number, number][] = []
  for (const a of byLength(assetsOf(script))) {
    const name = a.name.trim()
    for (const m of text.matchAll(new RegExp(`[@＠]${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'g'))) {
      const at = m.index
      if (at > 0 && ASCII.test(text[at - 1])) continue
      if (taken.some(([s, e]) => at < e && at + m[0].length > s)) continue
      taken.push([at, at + m[0].length])
      out.push({ text: name, asset: a.id })
    }
  }
  return dedupe(out)
}

// A Latin name or tail counts only as a whole word: "other" inside "each other" is no mention of "Father".
function has(text: string, piece: string): boolean {
  for (let at = text.indexOf(piece); at >= 0; at = text.indexOf(piece, at + 1)) {
    const before = ASCII.test(piece[0]) && at > 0 && ASCII.test(text[at - 1])
    const after = ASCII.test(piece[piece.length - 1]) && ASCII.test(text[at + piece.length] ?? '')
    if (!before && !after) return true
  }
  return false
}

function suffixOf(a: Asset, list: Asset[], text: string): string | undefined {
  const name = Array.from(a.name.trim())
  const min = Math.max(2, Math.ceil(name.length * 0.6))
  for (let k = name.length - 1; k >= min; k--) {
    const first = name[name.length - k]
    if (!first.trim() || (ASCII.test(first) && ASCII.test(name[name.length - k - 1]))) continue
    const tail = name.slice(-k).join('')
    if (has(text, tail) && list.filter((b) => b.name.trim().endsWith(tail)).length === 1) return tail
  }
  return undefined
}

export function backfill(script: Script, text: string, refs: EntityRef[] = []): EntityRef[] {
  const list = assetsOf(script)
  const kept = refs.filter((r) => text.includes(r.text) && list.some((a) => a.id === r.asset))
  const covered = kept.map((r) => r.text)
  const found: EntityRef[] = []
  for (const a of byLength(list)) {
    if (kept.some((r) => r.asset === a.id)) continue
    const name = a.name.trim()
    const hit = has(text, name) ? name : suffixOf(a, list, text)
    if (!hit || covered.some((c) => c.includes(hit))) continue
    covered.push(hit)
    found.push({ text: hit, asset: a.id })
  }
  return dedupe([...kept, ...found]).sort((a, b) => text.indexOf(a.text) - text.indexOf(b.text))
}

export function reconcile(script: Script, before: EntityRef[] | undefined, text: string): EntityRef[] {
  const ids = new Set(assetsOf(script).map((a) => a.id))
  return dedupe([...(before ?? []).filter((r) => ids.has(r.asset) && text.includes(r.text)), ...mentions(script, text)])
}

export const plotRefs = (script: Script, shot: Shot) => shot.plotRefs ?? backfill(script, shot.plot)

const resolved = (script: Script, refs: string[] = []) => refs.map((r) => findAsset(script, r)?.id).filter((id): id is string => !!id)

export function refAssets(script: Script, shot: Shot, field: 'imagePrompt' | 'videoPrompt'): Asset[] {
  const prompt = field === 'imagePrompt' ? shot.imageRefs : shot.videoRefs
  const ids = [
    ...resolved(script, shot.characters),
    ...(prompt ?? []).map((r) => r.asset),
    ...resolved(script, shot.scenes),
    ...resolved(script, shot.props),
    ...mentions(script, shot[field] || shot.plot).map((r) => r.asset),
  ]
  return [...new Set(ids)].map((id) => findAsset(script, id)!).filter(Boolean)
}

export function anchorRefs(script: Script, shot: Shot, field: 'imagePrompt' | 'videoPrompt'): EntityRef[] {
  const prompt = field === 'imagePrompt' ? shot.imageRefs : shot.videoRefs
  const pool = [...(prompt ?? []), ...plotRefs(script, shot), ...(shot.lines ?? []).flatMap((l) => l.refs ?? [])]
  const names = assetsOf(script).map((a) => ({ text: a.name.trim(), asset: a.id }))
  return [...pool, ...names].filter((r) => refable(r.text)).sort((a, b) => b.text.length - a.text.length)
}

export function spokenText(script: Script, lines: DialogueLine[], zh: boolean): string[] {
  const name = (id?: string) => (id ? findAsset(script, id)?.name : undefined)
  const sep = zh ? '：' : ': '
  return lines.filter((l) => l.text.trim()).map((l) => {
    const who = name(l.speaker)
    if (l.kind === 'voiceover') return `${who ? `[${zh ? '旁白' : 'Voice-over'}·${who}]` : `[${zh ? '旁白' : 'Voice-over'}]`}${sep}${l.text.trim()}`
    return who ? `${who}${sep}${l.text.trim()}` : l.text.trim()
  })
}

export function dialogueOf(script: Script, lines: DialogueLine[]): Pick<Shot, 'dialogue' | 'voiceover'> {
  const name = (id?: string) => (id ? findAsset(script, id)?.name : undefined)
  const speech = lines.filter((l) => l.kind === 'speech' && l.text.trim()).map((l) => (name(l.speaker) ? `${name(l.speaker)}：${l.text.trim()}` : l.text.trim()))
  return { dialogue: speech.join('\n'), voiceover: lines.filter((l) => l.kind === 'voiceover' && l.text.trim()).map((l) => l.text.trim()).join('\n') }
}

const str = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v as number | boolean))

export function parseRefs(v: unknown): EntityRef[] | undefined {
  if (!Array.isArray(v)) return undefined
  return dedupe(v.map((r: any) => ({ text: str(r?.text).trim(), asset: str(r?.asset_id ?? r?.assetId).trim() })).filter((r) => r.text && r.asset))
}

export function parseLines(v: unknown): DialogueLine[] | undefined {
  if (!Array.isArray(v)) return undefined
  return v.map((l: any): DialogueLine => ({
    text: str(l?.text).trim(),
    speaker: str(l?.character_ref).trim() || undefined,
    kind: l?.kind === 'voiceover' ? 'voiceover' : 'speech',
    refs: parseRefs(l?.entity_refs),
  })).filter((l) => l.text)
}

export function parseVideoRef(r: any): VideoReference | undefined {
  const v = r?.video_reference ?? (r?.start_time != null || r?.end_time != null ? r : undefined)
  if (!v) return undefined
  const image = str(v.reference_frame_image)
  return { start: Number(v.start_time) || 0, end: Number(v.end_time) || 0, image: image === 'null' || image === 'undefined' ? '' : image }
}

export function remapShot(s: Shot, ids: Map<string, string>): Shot {
  const map = (refs?: EntityRef[]) => refs?.map((r) => ({ ...r, asset: ids.get(r.asset) ?? r.asset }))
  return {
    ...s,
    plotRefs: map(s.plotRefs),
    imageRefs: map(s.imageRefs),
    videoRefs: map(s.videoRefs),
    lines: s.lines?.map((l) => ({ ...l, speaker: l.speaker && (ids.get(l.speaker) ?? l.speaker), refs: map(l.refs) })),
  }
}