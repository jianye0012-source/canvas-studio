import { editBase } from '../../../generation/base'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { angles: { type: 'angles'; h: number; v: number; zoom: number; wide?: boolean; prompt?: string } }
}

const AZIMUTHS: [number, string][] = [
  [0, 'front view'], [45, 'front-right quarter view'], [90, 'right side view'], [135, 'back-right quarter view'],
  [180, 'back view'], [225, 'back-left quarter view'], [270, 'left side view'], [315, 'front-left quarter view'],
]

const WIDE = 'wide-angle lens with strong perspective'

export function anglePrompt(h: number, v: number, zoom: number): string {
  const az = ((h % 360) + 360) % 360
  const dist = (a: number) => Math.min(Math.abs(az - a), 360 - Math.abs(az - a))
  const azKw = AZIMUTHS.reduce((best, cur) => (dist(cur[0]) < dist(best[0]) ? cur : best))[1]
  const elKw = v <= -15 ? 'low-angle shot' : v <= 15 ? 'eye-level shot' : v <= 45 ? 'elevated shot' : 'high-angle shot'
  const distKw = zoom <= 3 ? 'wide shot' : zoom <= 6 ? 'medium shot' : 'close-up'
  return `Show the same subject, scene and style from a new camera position: ${azKw}, ${elKw}, ${distKw}. Keep identity, clothing, colours and lighting consistent.`
}

export default {
  type: 'angles',
  output: 'image',
  needs: 'image',
  async build(op, inputs) {
    const prompt = [anglePrompt(op.h, op.v, op.zoom), op.wide && WIDE, op.prompt].filter(Boolean).join(', ')
    return editBase({ image: inputs.images[0], prompt, tool: 'angles' })
  },
  agent: { name: 'angles', params: (p) => ({ type: 'angles', h: Number(p.horizontal) || 0, v: Number(p.vertical) || 0, zoom: Number(p.zoom) || 5, ...(p.wide ? { wide: true } : {}) }) },
} satisfies OpDef<'angles'>
