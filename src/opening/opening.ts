import { imageDims } from '../platform/media'
import type { Built } from '../generation/ops'
import { videoSize } from '../generation/size'
import { editBase, i2vBase } from '../generation/base'
import { toolPrompt } from '../generation/toolPrompts'

export const OPENING_SECONDS = 5

/** What the title card may hold besides the image: only the title. A stray seal or signature turns into garbled glyphs once it moves. */
export const TITLE_ONLY = 'Write nothing but the title: no seal, stamp, signature, logo, watermark, caption, credits or small print anywhere in the picture.'

export interface PresetLook { content: string; refs: string[] }

export const DESIGN_LOOKS: Record<string, string> = {
  serifClassic: 'elegant high-contrast serif capitals with wide letter spacing, centred like the title of a prestige drama',
  condensedBold: 'tall condensed heavy sans-serif capitals stretched across the frame width, like an action film poster',
  brushInk: 'expressive hand-brushed lettering with wet ink edges and dry-brush streaks',
  typewriter: 'slightly uneven typewriter lettering with ink bleed, set small and off-centre like a typed document',
  chrome: 'bevelled chrome lettering with a hot glow and a horizontal lens flare, in a 1980s style',
  paperCut: 'layered paper cut-out letters casting soft shadows on each other, with a handmade craft look',
  scratched: 'distressed letters scratched into old film emulsion, with dust, grain and a faint flicker, in a horror tone',
}

export const MOTION_LOOKS: Record<string, string> = {
  pushIn: 'The camera pushes slowly toward the title while the background drifts softly out of focus',
  typeOn: 'The title types on letter by letter with a soft blinking cursor, then holds',
  smoke: 'Smoke rolls across the frame and thins away to reveal the title behind it',
  inkBleed: 'Ink spreads through paper fibres and gathers into the shape of the title',
  projector: 'The title flickers like an old film projector, with gate weave, dust and light leaks, then steadies',
  breakThrough: 'The title bursts through a pane of glass toward the camera, shards drifting past in slow motion',
  parallax: 'The title sits between foreground and background layers that slide past at different speeds',
}

const SMART_MOTION = 'Light sweeps across the title letters and a soft glow blooms, then the title settles'

export async function titleCardGraph(frame: string, title: string, look: PresetLook | null): Promise<Built> {
  const style = look?.content ? ` in this style: ${look.content}` : ', with typography that matches the mood of the image'
  const refs = look?.refs.length ? ' Match the lettering style of the other reference images.' : ''
  const letters = Array.from(new Intl.Segmenter().segment(title), (g) => g.segment).join(' ')
  const prompt = `Turn this film frame into a cinematic movie title card. Add the title text "${title}" (exactly these characters: ${letters}) ` +
    `as large, clearly legible title typography${style}, placed well in the composition with good contrast and a subtle glow or shadow. ` +
    `${toolPrompt('titleCard', TITLE_ONLY)}${refs}`
  return editBase({ image: frame, prompt, refs: look?.refs, tool: 'titleCard' })
}

/** `resolution` is a video resolution such as 720p; without one the title runs at the default video resolution. */
export async function titleMotionGraph(card: string, look: PresetLook | null, first?: string, resolution?: string): Promise<Built> {
  const [w, h] = await imageDims(card)
  const blend = first ? ' The shot starts on the live footage and transitions smoothly into the title card.' : ''
  const prompt = `Cinematic movie title sequence. ${look?.content || SMART_MOTION}, with a slow camera push in. ` +
    `The title stays sharp and legible and the background moves gently.${blend} Sound: a cinematic title hit with a soft riser.`
  return i2vBase({ first: first ?? card, last: first ? card : null, prompt, size: videoSize(w / h, resolution), seconds: OPENING_SECONDS, tool: 'titleMotion' })
}
