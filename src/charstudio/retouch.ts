export interface Control { key: string; min: number; max?: number; phrase: string; minus?: string; part?: string; toggle?: boolean }

export type Values = Record<string, number>

const one = (key: string, phrase: string, minus?: string): Control => ({ key, min: minus ? -100 : 0, phrase, minus })
const pair = (key: string, part: string, phrase: string, minus?: string): Control => ({ key, min: minus ? -100 : 0, phrase, minus, part })

export const FACE_TABS: { id: string; controls: Control[] }[] = [
  { id: 'skin', controls: [
    one('smooth', 'smooth the facial skin texture'),
    one('beauty', 'subtly beautify the face while keeping it natural'),
    one('texture', 'bring out fine natural skin texture on the face'),
    one('radiance', 'make the skin look radiant and luminous'),
    one('rosy', 'give the skin a healthy rosy tone'),
    one('fair', 'make the skin fairer'),
    { key: 'blemish', min: 0, phrase: 'remove blemishes, spots and acne', toggle: true },
  ] },
  { id: 'eyes', controls: [
    one('pouch', 'remove dark circles and eye bags'),
    pair('brightEye', 'eye', 'brighten {s}'),
    pair('eyeSize', 'eye', 'enlarge {s}', 'make {s} smaller'),
    pair('eyeWidth', 'eye', 'widen {s}', 'narrow {s}'),
    pair('eyeHeight', 'eye', 'open {s} taller', 'make {s} narrower vertically'),
    pair('eyeDistance', 'eye', 'move {s} farther from the nose', 'move {s} closer to the nose'),
    pair('eyeLid', 'eye', 'deepen the eyelid fold of {s}', 'flatten the eyelid fold of {s}'),
    pair('eyeTilt', 'eye', 'tilt the outer corner of {s} upward', 'tilt the outer corner of {s} downward'),
    pair('innerCorner', 'eye', 'open the inner corner of {s}', 'close the inner corner of {s}'),
    pair('eyeUpDown', 'eye', 'move {s} slightly up', 'move {s} slightly down'),
  ] },
  { id: 'brows', controls: [
    pair('browDistance', 'brow', 'move {s} farther apart', 'move {s} closer together'),
    pair('browHeight', 'brow', 'raise {s}', 'lower {s}'),
    pair('browRidge', 'brow', 'give {s} a higher arch', 'flatten the arch of {s}'),
    pair('browSize', 'brow', 'thicken {s}', 'thin {s}'),
    pair('browTilt', 'brow', 'angle {s} upward at the tail', 'angle {s} downward at the tail'),
    one('browDeepen', 'make the eyebrows darker and more defined'),
  ] },
  { id: 'nose', controls: [
    one('nasalRoot', 'raise the bridge between the eyes', 'lower the bridge between the eyes'),
    one('noseBridge', 'make the nose bridge higher', 'make the nose bridge lower'),
    one('noseTip', 'refine and lift the nose tip', 'make the nose tip rounder'),
    one('noseLength', 'make the nose longer', 'make the nose shorter'),
    one('noseSize', 'make the nose bigger', 'make the nose smaller'),
    one('noseWing', 'widen the nostrils', 'narrow the nostrils'),
  ] },
  { id: 'lips', controls: [
    one('mouthUpDown', 'move the mouth slightly up', 'move the mouth slightly down'),
    one('lowerLip', 'make the lower lip fuller', 'make the lower lip thinner'),
    one('mouthWidth', 'make the mouth wider', 'make the mouth narrower'),
    one('lipPlump', 'make the lips fuller', 'make the lips thinner'),
    one('smile', 'lift the mouth corners into a gentle smile', 'turn the mouth corners down'),
    one('mouthTilt', 'tilt the mouth up on the left', 'tilt the mouth up on the right'),
    one('mouthSize', 'make the mouth bigger', 'make the mouth smaller'),
    one('upperLip', 'make the upper lip fuller', 'make the upper lip thinner'),
    one('lipLines', 'smooth away the fine lines on the lips'),
    one('lipstick', 'deepen the lip makeup'),
  ] },
  { id: 'contour', controls: [
    one('forehead', 'make the forehead fuller and rounder', 'make the forehead flatter'),
    one('vFace', 'slim the jaw into a V-shaped face', 'make the lower face wider'),
    one('contourSmooth', 'smooth the facial contour lines'),
    one('smallFace', 'make the face smaller'),
    one('faceWidth', 'make the face narrower', 'make the face wider'),
    one('chinHeight', 'make the chin longer', 'make the chin shorter'),
    pair('mandible', 'jaw', 'slim {s}', 'widen {s}'),
    pair('cheekbone', 'cheek', 'reduce {s}', 'raise {s}'),
    pair('temple', 'temple', 'fill out {s}', 'hollow {s}'),
    one('midface', 'lengthen the midface', 'shorten the midface'),
    one('lowerFace', 'lengthen the lower face', 'shorten the lower face'),
    one('philtrum', 'lengthen the philtrum', 'shorten the philtrum'),
  ] },
]

export const BODY: Control[] = [
  one('chest', 'make the bust fuller', 'make the bust smaller'),
  one('heighten', 'make the person taller with longer body proportions'),
  one('hunch', 'straighten a hunched back into an upright posture'),
  one('legs', 'lengthen the legs'),
  one('squareShoulders', 'make the shoulders straighter and squarer'),
  one('smallHead', 'make the head smaller relative to the body'),
  one('slim', 'slim the whole body', 'make the body fuller'),
  one('belly', 'flatten the belly'),
  one('arms', 'slim the arms', 'make the arms thicker'),
  one('hip', 'make the hips fuller and rounder', 'make the hips narrower'),
  one('slimLegs', 'slim the legs'),
  pair('slimNeck', 'neck', 'slim the neck on {s}'),
  one('waist', 'slim the waist'),
  pair('swanNeck', 'neck', 'lengthen the neck on {s} into a swan neck'),
  one('shoulderWidth', 'make the shoulders narrower', 'make the shoulders broader'),
  one('fullBody', 'refine the whole body shape in a natural flattering way'),
]

export const CATCHLIGHTS = ['none', 'fresh', 'clear', 'radiant', 'autumn', 'lively', 'dewy', 'focused', 'luminous', 'starlight', 'crystal']

const CATCHLIGHT_WORDS: Record<string, string> = {
  fresh: 'soft fresh', clear: 'clear crisp', radiant: 'bright spirited', autumn: 'watery glistening', lively: 'lively sparkling',
  dewy: 'moist dewy', focused: 'small focused', luminous: 'luminous', starlight: 'star-shaped', crystal: 'crystal clear',
}

export const SMART: Values = { smooth: 20, radiance: 10, 'brightEye.l': 10, 'brightEye.r': 10, 'eyeSize.l': 10, 'eyeSize.r': 10, smile: 4, vFace: 10, chinHeight: 4 }

const SIDES: Record<string, [string, string, string]> = {
  eye: ['the left eye', 'the right eye', 'both eyes'],
  brow: ['the left eyebrow', 'the right eyebrow', 'both eyebrows'],
  jaw: ['the left jawline', 'the right jawline', 'the jawline'],
  cheek: ['the left cheekbone', 'the right cheekbone', 'the cheekbones'],
  temple: ['the left temple', 'the right temple', 'both temples'],
  neck: ['the left side', 'the right side', 'both sides'],
}

const degree = (v: number) => (Math.abs(v) <= 30 ? 'slightly ' : Math.abs(v) <= 65 ? '' : 'strongly ')

function say(c: Control, v: number, s?: string): string | null {
  if (!v) return null
  const text = c.toggle || v > 0 ? c.phrase : c.minus!
  return `${c.toggle ? '' : degree(v)}${s ? text.replace('{s}', s) : text}`
}

export function controlPhrases(controls: Control[], values: Values): string[] {
  return controls.flatMap((c) => {
    if (!c.part) return [say(c, values[c.key] ?? 0)]
    const [l, r] = [values[`${c.key}.l`] ?? 0, values[`${c.key}.r`] ?? 0]
    const [ls, rs, both] = SIDES[c.part]
    return l === r ? [say(c, l, both)] : [say(c, l, ls), say(c, r, rs)]
  }).filter((p): p is string => !!p)
}

export const LIGHT_ALPHA = 50

export const EYE_LIGHT: Control[] = [
  { ...pair('lightAlpha', 'eye', ''), max: 100 },
  pair('lightSize', 'eye', 'enlarge the catchlight in {s}'),
  { ...pair('lightRotate', 'eye', 'rotate the catchlight in {s} clockwise'), max: 99 },
  pair('lightX', 'eye', 'shift the catchlight in {s} to the right'),
  pair('lightY', 'eye', 'shift the catchlight in {s} downward'),
  { ...pair('lightFlip', 'eye', 'mirror the catchlight in {s} horizontally'), toggle: true },
]

export const EYE_LIGHT_KEYS = EYE_LIGHT.flatMap((c) => [`${c.key}.l`, `${c.key}.r`])

const strength = (v: number) => (v <= 30 ? 'faint ' : v <= 65 ? '' : 'intense ')

export function catchlightPhrases(id: string, values: Values): string[] {
  if (id === 'none') return []
  const [l, r] = [values['lightAlpha.l'] ?? LIGHT_ALPHA, values['lightAlpha.r'] ?? LIGHT_ALPHA]
  const [ls, rs, both] = SIDES.eye
  const add = (v: number, s: string) => (v ? [`add ${strength(v)}${CATCHLIGHT_WORDS[id]} catchlights to ${s}`] : [])
  return [...(l === r ? add(l, both) : [...add(l, ls), ...add(r, rs)]), ...controlPhrases(EYE_LIGHT.slice(1), values)]
}

export const sentence = (phrases: string[]) => (phrases.length ? `${phrases.join('; ')}.`.replace(/^./, (c) => c.toUpperCase()) : '')
