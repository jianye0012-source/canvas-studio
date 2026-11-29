import { fillPrompt, toolPrompt } from '../../generation/toolPrompts'
import { RELIGHT_PROMPT, RELIGHT_REF_PROMPT } from './prompts'

const RING = ['front', 'front-right', 'right', 'back-right', 'back', 'back-left', 'left', 'front-left']

export const LIGHT_DIRECTIONS = [...RING, ...RING.map((d) => `high-${d}`), ...RING.map((d) => `low-${d}`), 'top', 'bottom']

export const MAIN_DIRECTIONS = ['left', 'top', 'right', 'front', 'bottom', 'back']

export const RIM_DIRECTIONS = ['back-left', 'back', 'back-right', 'high-back-left', 'high-back', 'high-back-right', 'low-back-left', 'low-back', 'low-back-right']

export function lightPosition(dir: string): [number, number, number] {
  if (dir === 'top') return [0, 1, 0]
  if (dir === 'bottom') return [0, -1, 0]
  const tilt = dir.startsWith('high-') ? 1 : dir.startsWith('low-') ? -1 : 0
  const az = (RING.indexOf(dir.replace(/^(high|low)-/, '')) * Math.PI) / 4
  const el = (tilt * 35 * Math.PI) / 180
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)]
}

const SIDES: Record<string, string> = {
  front: 'the front', 'front-right': 'the front right', right: 'the right side', 'back-right': 'behind on the right',
  back: 'directly behind the subject', 'back-left': 'behind on the left', left: 'the left side', 'front-left': 'the front left',
}

function from(dir: string): string {
  if (dir === 'top') return 'a top light from directly above'
  if (dir === 'bottom') return 'an eerie under light from below'
  const side = SIDES[dir.replace(/^(high|low)-/, '')]
  return dir.startsWith('high-') ? `a high key light from ${side}, angled down` : dir.startsWith('low-') ? `a low key light from ${side}, angled up` : `a key light from ${side}`
}

const TONES: Record<string, string> = {
  warm: 'warm golden color temperature', cool: 'cool blue color temperature', neutral: 'neutral daylight color',
  sunset: 'orange sunset light', neon: 'pink and cyan neon light', moon: 'pale blue moonlight',
}

export interface LightLook { id: string; prompt?: string; direction?: string; brightness?: number; color?: string; swatch?: boolean; art: string }

export const LOOKS: LightLook[] = [
  { id: 'overexposedFilm', prompt: 'Kodak film texture, overexposed bright film look', brightness: 100, art: 'radial-gradient(circle at 50% 35%, #fff8e8, #f1d6b0 45%, #c9a27c)' },
  { id: 'blueBacklight', direction: 'low-back', color: '#2d34fa', art: 'radial-gradient(circle at 50% 100%, #4a5bff, #141a5c 55%, #05061a)' },
  { id: 'rembrandt', direction: 'high-front-left', art: 'linear-gradient(120deg, #e9c79a, #6b4a2c 45%, #120c08 70%)' },
  { id: 'cyberpunk', prompt: 'hazy night light from saturated magenta and cyan neon, deep shadows, minimalist background', art:'linear-gradient(135deg, #ff3fa4, #2a0f45 50%, #00e0ff)' },
  { id: 'sunsetPsychedelic', swatch: true, art: 'radial-gradient(circle at 50% 30%, #ffb03a, #e8421f 40%, #1f5f63 85%)' },
  { id: 'mysteryDark', prompt: 'Venetian blind lighting, mysterious and elegant', brightness: 10, art: 'repeating-linear-gradient(160deg, #3a3326 0 6px, #0d0b08 6px 14px)' },
  { id: 'goldenHour', prompt: 'turn the light and shadow into a golden hour look', art: 'linear-gradient(180deg, #ffd27a, #e08a3c 55%, #4b2a17)' },
  { id: 'nolanColdGray', prompt: 'cold desaturated steel-grey color grading with soft overcast light and dense blacks', art: 'linear-gradient(180deg, #a9b3ba, #59636b 55%, #1d2327)' },
]

const HUES: [number, string][] = [[15, 'red'], [40, 'orange'], [65, 'golden yellow'], [160, 'green'], [200, 'cyan'], [255, 'blue'], [290, 'purple'], [335, 'magenta'], [360, 'red']]

function colorName(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max - min < 0.12) return max > 0.85 ? 'pure white' : 'neutral grey'
  const d = max - min
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  const name = HUES.find(([limit]) => h * 60 <= limit)![1]
  return max - min < 0.35 ? `soft pale ${name}` : `saturated ${name}`
}

const LEVELS = ['very dark, low-key and moody', 'dim and moody', '', 'bright', 'very bright, high-key']

export interface Relight { direction?: string; tone?: string; brightness?: number; color?: string; rim?: string; prompt?: string; ref?: string }

export function relightPrompt(op: Relight, extra: string): string {
  const parts = op.direction ? [from(op.direction)] : []
  if (op.tone) parts.push(TONES[op.tone])
  if (op.color) parts.push(`${colorName(op.color)} colored light (${op.color})`)
  if (op.rim) parts.push(`a bright rim light from ${from(op.rim).replace(/^an? (high |low )?key light from /, '')} outlining the subject`)
  const level = op.brightness === undefined ? '' : LEVELS[Math.round(op.brightness / 25)]
  const look = [op.prompt, extra].filter(Boolean).join('. ')
  const light = parts.length ? `${op.ref ? ',' : ''} with ${parts.join(', ')}` : ''
  const after = `${level ? ` Make the overall lighting ${level}.` : ''}${look ? ` Lighting look: ${look}.` : ''}`
  const template = op.ref ? toolPrompt('relight.ref', RELIGHT_REF_PROMPT) : toolPrompt('relight', RELIGHT_PROMPT)
  return fillPrompt(template, { light, look: after })
}
