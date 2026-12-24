import { isKind, kindOf, nodeById } from '../canvas/store'
import { pickShots, scriptRatio, shotKey, type Asset, type Shot } from './script'

type Args = Record<string, any>

const filled = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)))

const asset = (a: Asset) => filled({ id: a.id, name: a.name, description: a.description })

const fullShot = (s: Shot) => filled({
  number: s.number, key: shotKey(s), duration: s.duration, plot: s.plot, shot_size: s.shotSize, camera: s.camera, lighting: s.lighting,
  emotion: s.emotion, dialogue: s.dialogue, audio: s.audio, characters: s.characters, scenes: s.scenes, props: s.props,
  image_prompt: s.imagePrompt, video_prompt: s.videoPrompt, voiceover: s.voiceover,
  dialogue_lines: s.lines?.map((l) => filled({ text: l.text, character_ref: l.speaker, kind: l.kind })),
})

export function readScript(args: Args) {
  const node = nodeById(String(args.id))
  if (!node) throw new Error(`no node ${JSON.stringify(args.id)}; call get_canvas for ids`)
  if (!isKind(node, 'script')) throw new Error(`${JSON.stringify(args.id)} is of type ${kindOf(node)}, not a storyboard script node`)
  const script = node.data.script
  if (!script) throw new Error(`${JSON.stringify(args.id)} has no shots: read a Markdown screenplay node with read_screenplay`)
  if (args.shots != null) return { shots: pickShots(script.shots, args.shots as unknown[]).map(fullShot) }
  return filled({
    title: script.title, style: script.style, aspect_ratio: scriptRatio(script),
    characters: script.characters.map(asset), scenes: script.scenes.map(asset), props: script.props?.map(asset),
    shots: script.shots.map((s) => filled({ number: s.number, key: shotKey(s), duration: s.duration, plot: s.plot })),
  })
}
