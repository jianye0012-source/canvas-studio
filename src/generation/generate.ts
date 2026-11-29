import { attachedPrompt } from './attachment'
import { shotListFrom } from '../tools/video/breakdown'
import { camerasDeferred, stripCameras, withCameras } from './cameraPresets'
import { t } from '../platform/i18n'
import { directionPrompt } from '../direction/direction'
import { withPaletteGrade } from '../direction/grade'
import { ask, WRITER_SYSTEM } from '../platform/llm'
import { resolveMarks } from './marks'
import { plainText } from './plainText'
import { materialOf } from './materials'
import { imageDims, videoDims } from '../platform/media'
import { AUTO_RATIO, HAN, KANA, likeOf, modelOf, ONE_PASS_MAX, ratioOf, VOICES, type VideoMode } from './models'
import type { SpeechSettings } from './settings'
import { spokenLine } from '../audio/speechScript'
import { KEEP, SOUNDTRACK, soundtrackIndex } from './soundtrack'
import { longTake, SINGLE_TAKE, takePlan } from './longTake'
import { FPS, takeGraph } from './continuation'
import { mediaInfo } from '../platform/mediaInfo'
import { SCORED, withPictureMood, withVideoFrames } from './linkMedia'
import { tasksOf, withPost, type Built } from './ops'
import { finishImage } from './finish'
import { opGraph, opMissing } from '../tools/ops'
import { scriptSystem } from '../script/script'
import episodeAssets from '../script/prompts/episode-assets.md?raw'
import { imageSize, videoSize } from './size'
import { EMOTION_IDS, fillerTags, MUSIC_LEVEL_DB, SFX_LEVEL_DB, speechInstruct, speechPost } from '../audio/speech'
import { currentOutput, isEdit, isKind, upstream, type NodeOf, type ReelNode } from '../canvas/store'
import { nodeDirection, nodeStyle } from './styleNode'
import { TALK } from './talking'
import { withControl } from '../tools/video/videoOps'
import { effectiveMode, FINAL_NOTE } from './videoModes'
import { toolPrompt } from './toolPrompts'
import { keyframeSlots, keyframeTakes } from './keyframes'
import { activeShots, shotPrompt, shotsProblem, shotsTotal } from './shots'
import { audioKind, realModel } from './modelRef'
import type { TaskSpec } from '../platform/gateway/tasks'

const seed = (fixed?: number) => (fixed !== undefined && fixed >= 0 ? fixed : undefined)

/** Models whose sampling steps the user can set; cloud models take a quality instead. */
export const tunable = (_model: string) => false

const takeSeconds = (node: NodeOf<'video'>) => Math.min(node.data.settings.duration, modelOf(node.data.model)?.durations?.[1] ?? node.data.settings.duration)
const carriesText = (n: ReelNode) => n.type === 'text' || n.type === 'memo'

export interface Inputs { prompt: string; images: string[]; videos: string[]; audios: string[]; names: Record<'image' | 'video' | 'audio', string[]>; control?: string }

/** The motion control (depth or pose video) connected to a video node, made or still to be made. */
export const controlOf = (node: ReelNode): ReelNode | undefined =>
  node.type === 'video' && !node.data.op ? upstream(node.id).find((n) => n.type === 'video' && n.data.op?.type === 'motion') : undefined

/** What a video node will be given once the nodes it is connected to have run: a picture still being rendered counts. */
export function plannedCounts(node: ReelNode) {
  const ups = upstream(node.id).filter((n) => n.data.op?.type !== 'motion')
  const count = (kind: string) => ups.filter((n) => n.type === kind && (currentOutput(n) || n.data.prompt.trim() || n.data.job)).length
  return { images: count('image'), videos: count('video'), audios: count('audio') }
}

export function gatherInputs(node: ReelNode): Inputs {
  const ups = upstream(node.id)
  // media models get plain text; text-to-text keeps the Markdown
  const media = node.type === 'image' || node.type === 'video' || node.type === 'audio'
  const texts = ups.filter(carriesText).map((n) => (media ? plainText(n.data.text) : n.data.text.trim())).filter(Boolean)
  const withOutput = (kind: string) => ups.filter((n) => n.type === kind && currentOutput(n))
  const isControl = (n: ReelNode) => node.type === 'video' && !node.data.op && n.data.op?.type === 'motion'
  const control = withOutput('video').find(isControl)
  const [images, videos, audios] = [withOutput('image'), withOutput('video').filter((n) => !isControl(n)), withOutput('audio')]
  const look = (node.type === 'image' || node.type === 'video') && !node.data.op ? directionPrompt(nodeDirection(node).direction, node.type === 'video' ? takeSeconds(node) : undefined) : ''
  return {
    prompt: [...texts, resolveMarks(node, images).trim(), look].filter(Boolean).join('\n'),
    images: images.map((n) => currentOutput(n)!),
    videos: videos.map((n) => currentOutput(n)!),
    audios: audios.map((n) => currentOutput(n)!),
    names: { image: images.map((n) => n.data.name), video: videos.map((n) => n.data.name), audio: audios.map((n) => n.data.name) },
    ...(control ? { control: currentOutput(control)! } : {}),
  }
}

export function resolveMentions(prompt: string, names: Inputs['names'], format: Record<'image' | 'video' | 'audio', (i: number) => string>): string {
  const all = (Object.keys(names) as ('image' | 'video' | 'audio')[]).flatMap((kind) => names[kind].map((name, i) => [name, format[kind](i)] as const))
  return all.sort((a, b) => b[0].length - a[0].length).reduce((text, [name, ref]) => text.split(`@${name}`).join(ref), prompt)
}

/** The prompt with each @mention written as the node's name, for a writing model that reads the names. */
function plain(inputs: Inputs): Inputs {
  const { names } = inputs
  return { ...inputs, prompt: resolveMentions(inputs.prompt, names, { image: (i) => names.image[i], video: (i) => names.video[i], audio: (i) => names.audio[i] }) }
}

const NONE = { image: () => '', video: () => '', audio: () => '' }

/** Mentions out of a prompt for a media model: a mentioned node is an input, its name is not part of the picture or sound. */
export const withoutNames = (prompt: string, names: Inputs['names']) => resolveMentions(prompt, names, NONE).replace(/[ \t]{2,}/g, ' ').replace(/ *\n */g, '\n').trim()

const bare = (inputs: Inputs): Inputs => ({ ...inputs, prompt: withoutNames(inputs.prompt, inputs.names) })

/** How references are cited in a prompt for multi-image models. */
const IMAGE_REFS = { image: (i: number) => `image ${i + 1}`, video: (i: number) => `video ${i + 1}`, audio: (i: number) => `audio ${i + 1}` }

/** Kept for tools that tell a ComfyReel H3 file apart; no local model files any more. */
export const isH3 = (_file: string) => false

const H3_REFS = { image: (i: number) => `<Picture ${i + 1}>`, video: (i: number) => `<Video ${i + 1}>`, audio: (i: number) => `<Audio ${i + 1}>` }

const KEEP_BACKGROUND = 'Keep the original background unchanged.'

async function imageGraph(node: NodeOf<'image'>, inputs: Inputs): Promise<Built> {
  const { model, settings } = node.data
  if (settings.background === 'keep' && inputs.images.length) inputs = { ...inputs, prompt: `${inputs.prompt}\n${KEEP_BACKGROUND}` }
  const [width, height] = imageSize(settings)
  const edit = inputs.images.length > 0
  const prompt = edit ? resolveMentions(inputs.prompt, inputs.names, IMAGE_REFS) : bare(inputs).prompt
  const task: TaskSpec = {
    kind: 'image',
    model: realModel(model),
    params: {
      prompt, images: inputs.images, width, height, count: settings.count, seed: seed(settings.seed), quality: settings.quality, resolution: settings.resolution,
      ...(settings.ratio !== AUTO_RATIO ? { ratio: settings.ratio } : {}),
    },
    // models that do not take an exact size come back at their own: bring them to the size the node asks for
    post: { fit: { width, height, mode: 'cover' } },
  }
  return { task }
}

export const REF_GRAPH = 'reference'

/** A video task for a node: the mode decides which inputs go and how. */
function videoTask(node: NodeOf<'video'>, mode: string, prompt: string, inputs: Pick<Inputs, 'images' | 'videos' | 'audios'>, width: number, height: number, seconds: number): TaskSpec {
  const { settings } = node.data
  return {
    kind: 'video',
    model: realModel(node.data.model),
    params: {
      prompt, mode, images: inputs.images, videos: inputs.videos, audios: inputs.audios, width, height, seconds, resolution: settings.resolution,
      seed: seed(settings.seed), ...(settings.ratio !== AUTO_RATIO ? { ratio: settings.ratio } : {}), camera: settings.cameras?.includes('static') ? 'fixed' : undefined,
    },
  }
}

async function songTake(node: NodeOf<'video'>, mode: VideoMode, inputs: Inputs, width: number, height: number, turbo: boolean): Promise<Built | null> {
  const talking = mode === 'talking'
  if (!talking && mode !== 'reference' && mode !== 'audioRef') return null
  const track = talking ? 0 : soundtrackIndex(inputs.prompt, inputs.names.audio)
  const song = inputs.audios[track]
  if (!song || (await mediaInfo(song)).duration <= SINGLE_TAKE + 0.1) return null
  const rest = talking ? inputs : withoutAudio(inputs, track)
  const images = mode === 'audioRef' ? [] : inputs.images.slice(0, 9)
  const text = resolveMentions(rest.prompt, rest.names, { ...H3_REFS, video: (i) => rest.names.video[i], audio: () => SOUNDTRACK })
  return longTake({ ...(await takePlan({
    prompt: talking ? [TALK, text].filter(Boolean).join('\n') : `${text}\n${KEEP}`,
    width, height, turbo, first: talking ? images[0] : undefined, refs: images, song,
  })), model: realModel(node.data.model) })
}

function withoutAudio(inputs: Inputs, at: number): Inputs {
  const keep = <T>(list: T[]) => list.filter((_, i) => i !== at)
  return {
    ...inputs,
    prompt: inputs.prompt.split(`@${inputs.names.audio[at]}`).join(SOUNDTRACK),
    audios: keep(inputs.audios),
    names: { ...inputs.names, audio: keep(inputs.names.audio) },
  }
}

/** The pictures in the order a video starts from them: first and last frame mode can swap its two. */
export const framesInOrder = <T>(mode: VideoMode, images: T[], swap?: boolean): T[] => (mode === 'frames' && swap && images.length === 2 ? [images[1], images[0]] : images)

async function videoGraph(node: NodeOf<'video'>, inputs: Inputs): Promise<Built> {
  const { settings } = node.data
  const mode = effectiveMode(settings.mode, { images: inputs.images.length, videos: inputs.videos.length, audios: inputs.audios.length })
  const onFrame = ['image', 'frames', 'talking'].includes(mode) && inputs.images.length > 0
  const follow = onFrame ? imageDims(framesInOrder(mode, inputs.images, settings.swapFrames)[0]) : settings.ratio === AUTO_RATIO && inputs.videos.length ? videoDims(inputs.videos[0]) : null
  const [width, height] = settings.size ?? videoSize(follow ? await follow.then(([w, h]) => w / h) : ratioOf(settings.ratio), settings.resolution)
  const turbo = settings.quality === 'fast'
  const [min, max] = settings.oneTake ? [5, ONE_PASS_MAX] : modelOf(node.data.model)?.durations ?? [5, 10]
  const shots = activeShots(settings.shots, mode)
  const problem = shots.length ? shotsProblem(shots, max) : null
  if (problem) throw new Error(problem)
  const duration = Math.min(max, Math.max(min, shots.length ? shotsTotal(shots) : settings.duration))
  const [first, last = null] = mode === 'text' ? [] : framesInOrder(mode, inputs.images, settings.swapFrames)
  const effect = materialOf(settings.effect)?.prompt
  inputs = { ...inputs, prompt: camerasDeferred(mode) ? stripCameras(inputs.prompt) : await withCameras(inputs.prompt, settings.cameras ?? []) }
  if (settings.attachment) inputs = { ...inputs, prompt: await attachedPrompt(inputs.prompt, settings.attachment) }
  if (effect) inputs = { ...inputs, prompt: `${inputs.prompt}\nEffect: ${effect}.` }
  if (shots.length) inputs = { ...inputs, prompt: shotPrompt(inputs.prompt, shots) }
  const draft = settings.finalOf ? upstream(node.id).find((n) => n.id === settings.finalOf) : undefined
  if (draft) inputs = { ...inputs, prompt: `${inputs.prompt}
@${draft.data.name} ${toolPrompt('final', FINAL_NOTE)}`.trim() }
  if (mode === 'keyframes') {
    const resolve = (text: string) => bare({ ...inputs, prompt: text }).prompt
    return keyframeTakes(keyframeSlots(node), settings.duration, bare(inputs).prompt, resolve, settings.resolution, turbo, realModel(node.data.model))
  }
  if (settings.tail !== undefined && inputs.videos.length) {
    // carry the connected clip on from a moment of it
    const [w, h] = await videoDims(inputs.videos[0])
    const [tw, th] = videoSize(w / h, settings.resolution)
    return takeGraph({
      prompt: resolveMentions(inputs.prompt, inputs.names, H3_REFS), width: tw, height: th, turbo, refs: inputs.images.slice(0, 9),
      frames: Math.round(duration * FPS), tail: { video: inputs.videos[0], from: Math.round(settings.tail * FPS), sound: true }, model: realModel(node.data.model),
    })
  }
  const song = await songTake(node, mode, inputs, width, height, turbo)
  if (song) return song
  const refMode = (mode === 'reference' || mode === 'imageRef' || mode === 'videoRef' || mode === 'audioRef')
  if (refMode) {
    const use = { images: mode === 'videoRef' || mode === 'audioRef' ? [] : inputs.images, videos: mode === 'imageRef' || mode === 'audioRef' ? [] : inputs.videos, audios: mode === 'imageRef' || mode === 'videoRef' ? [] : inputs.audios }
    const track = soundtrackIndex(inputs.prompt, inputs.names.audio)
    const text = resolveMentions(inputs.prompt, inputs.names, H3_REFS)
    const task = videoTask(node, 'ref', track >= 0 ? `${text}\n${KEEP}` : text, use, width, height, duration)
    return track >= 0 && use.audios[track] ? { task: { ...task, post: { soundtrack: { src: use.audios[track] } } } } : { task }
  }
  inputs = bare(inputs)
  if (!first) return { task: videoTask(node, 't2v', inputs.prompt, { images: [], videos: [], audios: [] }, width, height, duration) }
  if (mode === 'talking' && inputs.audios[0]) {
    const voice = inputs.audios[0]
    const seconds = Math.min(max, Math.max(min, (await mediaInfo(voice)).duration || duration))
    const task = videoTask(node, 'lipsync', [TALK, inputs.prompt].filter(Boolean).join('\n'), { images: [first], videos: [], audios: [voice] }, width, height, seconds)
    return { task: { ...task, post: { soundtrack: { src: voice } } } }
  }
  return { task: videoTask(node, mode === 'frames' && last ? 'flf' : 'i2v', inputs.prompt, { images: mode === 'frames' && last ? [first, last] : [first], videos: [], audios: [] }, width, height, duration) }
}

const PAUSE = /<#([\d.]+)#>/g

export const EMOTIONS = ['Happy', 'Angry', 'Sad', 'Fear', 'Hate', 'Low', 'Surprise', 'Neutral']

const speechText = (inputs: Inputs, pause: string, tags = false) => resolveMentions(
  fillerTags(inputs.prompt.replace(PAUSE, pause), tags),
  inputs.names,
  { image: () => '', video: () => '', audio: () => '' },
).replace(/[ \t]{2,}/g, ' ').trim()

export const voiceReference = (node: NodeOf<'audio'>, inputs: Inputs) => inputs.audios[0] ?? node.data.settings.voiceRef

const langOf = (text: string) => (KANA.test(text) ? 'ja' : HAN.test(text) ? 'zh' : 'en')

/** A line of speech on the speech model, with the voice, speed, mood and the sound steps after it. */
export async function speechGraph(model: string, text: string, settings: SpeechSettings, reference?: string): Promise<Built> {
  const voice = settings.voice ?? VOICES[0]
  const instruct = speechInstruct(settings)
  const task: TaskSpec = {
    kind: 'speech',
    model: realModel(model),
    params: {
      text, voice, ...(reference ? { voiceRef: reference } : {}), speed: settings.speed ?? 1, lang: langOf(text),
      ...(settings.emotion ? { emotion: EMOTION_IDS[settings.emotion] ?? settings.emotion.toLowerCase() } : {}), ...(instruct ? { instructions: instruct } : {}),
    },
  }
  const post = speechPost(settings)
  return { task: post ? { ...task, post } : task }
}

async function audioGraph(node: NodeOf<'audio'>, inputs: Inputs): Promise<Built> {
  const { model, settings } = node.data
  const kind = audioKind(model, modelOf(model)?.caps)
  if (kind === 'speech') return speechGraph(model, await spokenLine(speechText(inputs, '… ', true)), settings, voiceReference(node, inputs))
  inputs = bare(inputs)
  inputs = { ...inputs, prompt: await withPictureMood(inputs.prompt, inputs.images) }
  if (kind === 'sfx') {
    return { task: { kind: 'sfx', model: realModel(model), params: { prompt: inputs.prompt, seconds: Math.min(settings.duration, 47) }, post: { audio: { loudness: SFX_LEVEL_DB } } } }
  }
  return { task: { kind: 'music', model: realModel(model), params: { prompt: inputs.prompt, lyrics: settings.lyrics ?? '', seconds: settings.duration, instrumental: !settings.lyrics?.trim() }, post: { audio: { loudness: MUSIC_LEVEL_DB } } } }
}

function withSeed(built: Built, fixed?: number): Built {
  if (fixed === undefined || fixed < 0) return built
  return { ...built, task: tasksOf(built).map((t) => ({ ...t, params: { ...t.params, seed: fixed } })) }
}

export function writes(node: ReelNode): boolean {
  return (node.type === 'text' || node.type === 'script') && !node.data.op
}

/** `job`: the node's job id, under which the server keeps the request running if the page goes away. */
export async function write(node: ReelNode, job = ''): Promise<string> {
  const inputs = gatherInputs(node)
  if (node.type === 'script' && inputs.videos.length) return shotListFrom(inputs.videos[0], scriptSystem(node.data.settings.preset), plain(inputs).prompt, job)
  if (node.type !== 'script') {
    const [prompt, images] = await withVideoFrames(plain(inputs).prompt, inputs.images, inputs.videos)
    return ask(prompt, WRITER_SYSTEM, images, job)
  }
  const cast = upstream(node.id)
    .filter((n): n is NodeOf<'image'> => isKind(n, 'image') && !!currentOutput(n))
    .flatMap((n, i) => (n.data.subject ? [`image ${i + 1} shows ${n.data.subject.kind} "${n.data.name}"`] : []))
  const note = cast.length ? `\n\nReference images: ${cast.join('; ')}. Use these exact names in the script.` : ''
  // a storyboard of a screenplay episode keeps to the screenplay's cast, which the node carries as data rather than in its prompt
  const assets = node.data.cast ? `\n${episodeAssets.replace('{assets}', node.data.cast).trim()}` : ''
  return ask(plain(inputs).prompt + assets + note, scriptSystem(node.data.settings.preset), inputs.images, job)
}

export function buildGraph(node: ReelNode, take = 0): Promise<Built> {
  const inputs = gatherInputs(node)
  if (node.data.op) {
    const extra = withoutNames(node.data.prompt, inputs.names)
    return opGraph(node.data.op, inputs, extra, node)
  }
  const palette = nodeDirection(node).direction.palette
  if (node.type === 'video') {
    const fixed = node.data.settings.seed
    const seeded = fixed !== undefined && fixed >= 0 ? (fixed + take) % 2 ** 31 : undefined
    void nodeStyle(node)
    return videoGraph(node, inputs).then((built) => withSeed(withPaletteGrade(inputs.control && !built.chain ? withControl(built, inputs.control, node.data.settings.controlStrength) : built, palette), seeded))
  }
  if (node.type === 'audio') return audioGraph(node, inputs)
  const image = node as NodeOf<'image'>
  return imageGraph(image, inputs.images.length ? inputs : bare(inputs)).then((built) => finishImage(withPaletteGrade(built, palette), image.data.settings))
}

export function inputKey(node: ReelNode): string {
  const { model, settings, op } = node.data
  const timeline = isEdit(node) ? node.data.timeline : undefined
  const inputs = gatherInputs(node)
  const { prompt, images, videos, audios, control } = inputs
  return JSON.stringify([{ prompt, images, videos, audios, control }, model, settings, op, timeline?.clips, timeline?.texts, timeline?.subtitles])
}

/** The feature a node runs on, for "not installed" checks; models live in channels now, so there is nothing to install. */
export function graphFor(_node: ReelNode, _model?: string): string {
  return ''
}

export function modeGraph(_mode: VideoMode, _graphs: string[]): string {
  return ''
}

/** What a node lacks to run: a model of its kind in the channels. */
export const notInstalled = (node: ReelNode, _model = node.data.model): string[] => {
  void node
  return []
}

export type Need = 'prompt' | 'image' | 'promptOrImage' | 'media' | 'promptOrMedia'

export function missingInput(node: ReelNode): Need | null {
  const inputs = gatherInputs(node)
  const own = node.type === 'video' && camerasDeferred(node.data.settings.mode) ? stripCameras(node.data.prompt) : node.data.prompt.trim()
  const typed = !!own || upstream(node.id).some((n) => carriesText(n) && n.data.text.trim())
  const media = inputs.images.length + inputs.videos.length + inputs.audios.length > 0
  const { op } = node.data
  if (node.type === 'script') return typed || inputs.videos.length ? null : 'prompt'
  if (node.type === 'text') return typed ? null : 'prompt'
  if (op) return opMissing(op, inputs, typed)
  if (node.type === 'video') return typed || media ? null : 'promptOrMedia'
  if (node.type === 'image') return typed || inputs.images.length ? null : 'promptOrMedia'
  const pictured = node.type === 'audio' && SCORED.includes(likeOf(node.data.model)) && inputs.images.length > 0
  return typed || pictured ? null : 'prompt'
}

export function canGenerate(node: ReelNode): boolean {
  if (node.type === 'group' || node.type === 'memo' || node.type === 'style') return false
  return !missingInput(node)
}

export { withPost }
void t
