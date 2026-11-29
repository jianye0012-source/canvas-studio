export interface MaterialGroup { key: string; noun: string; items: string[]; colors?: string[] }

export const MATERIALS: MaterialGroup[] = [
  {
    key: 'eyebrow',
    noun: 'eyebrows',
    items: ['Natural', 'StraightBrows', 'BoldBrows', 'Crescent', 'HighArch', 'Full', 'SoftArch', 'Untamed', 'BarelyThere', 'Classic', 'SilkyMatte', 'SoftBrown', 'Fluffy'],
    colors: ['#000000', '#6c4218', '#896429', '#9c3a27'],
  },
  {
    key: 'contacts',
    noun: 'colored contact lenses',
    items: ['Amber', 'OliveGreen', 'DimensionalGray', 'DustyPink', 'SparklingViolet', 'MochaBrown', 'AshGray', 'GoldenBrown', 'BlackIris', 'DarkRim', 'Ruby', 'DarkBrown', 'GoldenAmber'],
  },
  {
    key: 'underEye',
    noun: 'under-eye fullness (aegyo-sal)',
    items: ['BareLook', 'Natural', 'NaturallyDefined', 'Cute', 'Innocent', 'HalfMoon', 'Youthful', 'Glitter'],
  },
  {
    key: 'eyeshadow',
    noun: 'eyeshadow',
    items: ['NudeApricot', 'Natural', 'InnocentEyes', 'FreshGlow', 'BeautyMark', 'CatEye', 'Shimmer', 'Party', 'Candy', 'EarthTones', 'SculptedEyes', 'Begonia'],
  },
  {
    key: 'eyelash',
    noun: 'eyelashes',
    items: ['Natural', 'SoftAllure', 'Sweet', 'LiftedLashes', 'Fairy', 'ShortLashes', 'Fishtail', 'Manga', 'LowerLashes', 'Inverted', 'UpperLashes', 'Full', 'Sunflower', 'Curled'],
  },
  {
    key: 'contour',
    noun: 'contouring',
    items: ['Defined', 'Natural', 'VShape', 'Elegant', 'Sculpted', 'WesternGlam', 'StraightBridge', 'Bronze', 'DeepContours', 'BoxTip', 'ShortNose'],
  },
  {
    key: 'blush',
    noun: 'blush',
    items: ['FreshGlow', 'UnderEye', 'French', 'SoftMood', 'AlpineFlush', 'Cheeks', 'TipsyFlush', 'FrostyFlush', 'SunKissed', 'Rosy', 'PeachPink', 'Youthful'],
    colors: ['#ff74b2', '#ffe362', '#d2807a', '#c68291', '#ff866a'],
  },
  {
    key: 'lip',
    noun: 'lip color',
    items: [
      'CoralPink', 'NudePink', 'Peach', 'Cherry', 'Pumpkin', 'BrightOrange', 'TrueRed', 'Grapefruit', 'Berry',
      'RosewoodPink', 'Rose', 'DragonFruit', 'Jelly', 'NudeBrown', 'BrickRed', 'BlackCherry', 'Fuchsia',
    ],
  },
  {
    key: 'accents',
    noun: 'face decoration',
    items: ['UnderEyeGems', 'Freckles', 'VacationFreckles', 'SoftFreckles', 'NaturalFreckles', 'AmericanFreckles'],
  },
  {
    key: 'eyeliner',
    noun: 'eyeliner',
    items: ['Subtle', 'DeepSet', 'SweetAndEdgy', 'KoreanStyle', 'PuppyEyes', 'Classic', 'FullRim', 'OpenLowerLiner', 'SoftFeatures', 'Winged', 'Sharp'],
    colors: ['#351c1a', '#000000', '#655040', '#654217', '#9d241c', '#960365'],
  },
  {
    key: 'highlight',
    noun: 'highlighter',
    items: ['UnderEyeBrightening', 'Plump', 'Smooth', 'Hydrated', 'Voluminous', 'StraightBridge', 'Luminous', 'Dewy', 'LitFromWithin'],
  },
]

const words = (key: string) => key.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase()

export const MAKEUP_ALPHA = 50

const level = (v: number) => (v < 35 ? 'light, sheer' : v > 70 ? 'bold, intense' : 'natural-looking')

export const groupColor = (g: MaterialGroup, colors: Record<string, string>) => (g.colors?.includes(colors[g.key]) ? colors[g.key] : g.colors?.[0])

export function makeupPrompt(picked: Record<string, string>, strengths: Record<string, number>, colors: Record<string, string>): string {
  const parts = MATERIALS.filter((g) => picked[g.key]).map((g) => {
    const color = g.colors && g.colors.length > 1 ? ` in ${groupColor(g, colors)}` : ''
    return `${level(strengths[g.key] ?? MAKEUP_ALPHA)} ${words(picked[g.key])} ${g.noun}${color}`
  })
  return parts.length ? `Apply makeup: ${parts.join(', ')}.` : ''
}
