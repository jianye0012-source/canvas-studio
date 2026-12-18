import { assetGroups, spokenText } from './entityRefs'
import { ask } from '../platform/llm'
import { fill } from '../platform/prompt'
import compose from './prompts/compose.md?raw'
import composeGuide from './prompts/compose-guide.md?raw'
import { toolPrompt } from '../generation/toolPrompts'
import { isChinese, scriptOf, shotAssets, shotKey, signature, type Script, type Shot } from './script'
import { useReel } from '../canvas/store'

export type PromptState = 'empty' | 'stale' | 'ready'

export function promptState(s: Shot): PromptState {
  if (!s.imagePrompt.trim() || !s.videoPrompt.trim()) return 'empty'
  return s.composed === signature(s) ? 'ready' : 'stale'
}

type Prompts = Pick<Shot, 'imagePrompt' | 'videoPrompt'>

export const COMPOSE_GUIDE = fill(composeGuide)

export const composeSystem = () => fill(compose, { guide: fill(toolPrompt('script.compose', COMPOSE_GUIDE)) })

function concat(script: Script, shot: Shot): Prompts {
  const sep = isChinese(script) ? '。' : '. '
  const assets = shotAssets(script, shot).map((a) => `${a.name}: ${a.description}`)
  return {
    imagePrompt: [shot.shotSize, shot.plot, ...assets, shot.lighting, script.style].filter(Boolean).join(sep),
    videoPrompt: [
      shot.plot,
      shot.camera,
      shot.emotion,
      ...(shot.lines?.length ? spokenText(script, shot.lines, isChinese(script)) : [shot.dialogue && `"${shot.dialogue}"`]),
    ].filter(Boolean).join(sep),
  }
}

const CHUNK = 20

async function smart(script: Script, shots: Shot[]): Promise<Record<string, Prompts>> {
  const input = {
    style: script.style,
    assets: assetGroups(script).flatMap(([kind, list]) => list.map((a) => ({ kind, name: a.name, description: a.description }))),
    shots: shots.map((s) => ({
      id: shotKey(s), duration_seconds: s.duration, plot: s.plot, shot_size: s.shotSize, camera_movement: s.camera, lighting: s.lighting,
      emotion: s.emotion,
      dialogue: s.dialogue,
      dialogue_lines: s.lines && spokenText(script, s.lines, isChinese(script)),
      voiceover: s.voiceover,
      audio: s.audio,
      assets: shotAssets(script, s).map((a) => a.name),
    })),
  }
  const text = await ask(JSON.stringify(input), composeSystem())
  const raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))
  const rows: [string, Prompts][] = (raw.shots ?? []).map((r: any) => [String(r.id), { imagePrompt: String(r.image_prompt ?? '').trim(), videoPrompt: String(r.video_prompt ?? '').trim() }])
  return Object.fromEntries(rows.filter(([, p]) => p.imagePrompt && p.videoPrompt))
}

function apply(nodeId: string, shots: Shot[], result: Record<string, Prompts>) {
  const sent = Object.fromEntries(shots.map((s) => [shotKey(s), signature(s)]))
  const latest = scriptOf(nodeId)
  if (!latest) return
  const next = latest.shots.map((s) => (result[shotKey(s)] && sent[shotKey(s)] ? { ...s, ...result[shotKey(s)], composed: sent[shotKey(s)] } : s))
  useReel.getState().patch(nodeId, { script: { ...latest, shots: next } })
}

export async function composePrompts(nodeId: string, ids: string[], useAgent: boolean): Promise<{ done: number; failed: number }> {
  const script = scriptOf(nodeId)
  if (!script) return { done: 0, failed: 0 }
  const shots = script.shots.filter((s) => ids.includes(shotKey(s)))
  if (!useAgent) {
    apply(nodeId, shots, Object.fromEntries(shots.map((s) => [shotKey(s), concat(script, s)])))
    return { done: shots.length, failed: 0 }
  }
  let done = 0
  let error: Error | null = null
  for (let i = 0; i < shots.length; i += CHUNK) {
    const part = shots.slice(i, i + CHUNK)
    try {
      const result = await smart(script, part)
      apply(nodeId, part, result)
      done += part.filter((s) => result[shotKey(s)]).length
    } catch (e) {
      error = e instanceof Error ? e : new Error(String(e))
    }
  }
  if (!done && error) throw error
  return { done, failed: shots.length - done }
}