import type { Control } from './retouch'

export interface Choice { id: string; options: string[]; prompt: (o: string) => string }

const words = (map: Record<string, string>) => (o: string) => map[o]

export const AGES: Record<string, string> = {
  child: 'a young child',
  teen: 'a teenager',
  young: 'a young adult in their twenties',
  middle: 'a middle-aged adult',
  senior: 'an elderly senior',
}

export const BASIC: Choice[] = [
  {
    id: 'gender',
    options: ['female', 'male'],
    prompt: words({ female: 'Change the person into a woman with the same overall look.', male: 'Change the person into a man with the same overall look.' }),
  },
  { id: 'age', options: Object.keys(AGES), prompt: (o) => `Make the person look like ${AGES[o]}, adjusting face, skin and body naturally for that age.` },
  {
    id: 'region',
    options: ['eastAsia', 'europe', 'middleEast', 'africa', 'other'],
    prompt: words({
      eastAsia: 'Give the person East Asian facial features.',
      europe: 'Give the person European facial features.',
      middleEast: 'Give the person Middle Eastern facial features.',
      africa: 'Give the person African facial features.',
      other: 'Give the person mixed-heritage facial features.',
    }),
  },
  {
    id: 'era',
    options: ['ancient', 'recent', 'modern', 'future'],
    prompt: words({
      ancient: 'Restyle the clothing and hair to fit ancient times.',
      recent: 'Restyle the clothing and hair to fit the early twentieth century.',
      modern: 'Restyle the clothing and hair to fit the present day.',
      future: 'Restyle the clothing and hair to fit a futuristic setting.',
    }),
  },
]

export const FACE: Choice[] = [
  {
    id: 'faceShape',
    options: ['round', 'long', 'soft', 'strong', 'slim', 'balanced'],
    prompt: words({
      round: 'Give the face a rounder shape.',
      long: 'Give the face a longer oval shape.',
      soft: 'Give the face soft gentle contours.',
      strong: 'Give the face strong defined bone structure.',
      slim: 'Give the face a slim narrow shape.',
      balanced: 'Give the face balanced harmonious proportions.',
    }),
  },
  {
    id: 'eyeShape',
    options: ['round', 'long', 'peach', 'phoenix'],
    prompt: words({
      round: 'Make the eyes round and large.',
      long: 'Make the eyes long and narrow.',
      peach: 'Give the eyes a charming peach-blossom shape with slightly upturned outer corners.',
      phoenix: 'Give the eyes an elegant phoenix shape with lifted outer corners.',
    }),
  },
  {
    id: 'eyelid',
    options: ['double', 'inner', 'outer'],
    prompt: words({
      double: 'Give the eyes a clear double eyelid.',
      inner: 'Give the eyes an inner-fold double eyelid.',
      outer: 'Give the eyes an outer-fold double eyelid.',
    }),
  },
  {
    id: 'brow',
    options: ['crescent', 'straight', 'sword', 'coarse', 'arched'],
    prompt: words({
      crescent: 'Shape the eyebrows into soft crescents.',
      straight: 'Shape the eyebrows straight.',
      sword: 'Shape the eyebrows into bold rising sword brows.',
      coarse: 'Make the eyebrows thick, coarse and flat.',
      arched: 'Shape the eyebrows with a high arch.',
    }),
  },
  { id: 'aegyo', options: ['none', 'present'], prompt: words({ none: 'Remove the puffy under-eye fat pads.', present: 'Add soft aegyo-sal under the eyes.' }) },
  { id: 'dimples', options: ['none', 'present'], prompt: words({ none: 'Remove any dimples.', present: 'Add cute dimples to the cheeks.' }) },
  {
    id: 'skinTone',
    options: ['warm', 'neutral', 'cool'],
    prompt: words({ warm: 'Give the skin a warm undertone.', neutral: 'Give the skin a neutral undertone.', cool: 'Give the skin a cool undertone.' }),
  },
  {
    id: 'emotion',
    options: ['neutral', 'calm', 'happy'],
    prompt: words({ neutral: 'Give the person a neutral expression.', calm: 'Give the person a calm relaxed expression.', happy: 'Give the person a happy smiling expression.' }),
  },
]

export const FACE_SLIDERS: Control[] = [
  { key: 'eyeScale', min: -100, phrase: 'make the eyes bigger', minus: 'make the eyes smaller' },
  { key: 'cheekboneHeight', min: -100, phrase: 'raise the cheekbones', minus: 'lower the cheekbones' },
  { key: 'jawWidth', min: -100, phrase: 'widen the jaw', minus: 'narrow the jaw' },
  { key: 'chinLength', min: -100, phrase: 'lengthen the chin', minus: 'shorten the chin' },
  { key: 'lipThickness', min: -100, phrase: 'make the lips thicker', minus: 'make the lips thinner' },
  { key: 'hairline', min: -100, phrase: 'lower the hairline', minus: 'raise the hairline' },
]
