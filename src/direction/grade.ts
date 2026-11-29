import type { Built } from '../generation/ops'
import { hexToRgb, isHex, labToRgb, rgbToHex, rgbToLab } from './color'
import type { Palette } from './direction'

export const DEFAULT_GRADE = 0.5

const SHARES = [0.36, 0.24, 0.18, 0.13, 0.09]

const CHROMA_SPREAD = 12

const share = (i: number) => SHARES[i] ?? SHARES.at(-1)!

export const gradeOf = (p: Palette | undefined) => (p && p.colors.some(isHex) ? p.grade ?? DEFAULT_GRADE : 0)

export function gradeColors(colors: string[]): string[] {
  const labs = colors.map((c) => rgbToLab(hexToRgb(c)))
  const total = labs.reduce((s, _, i) => s + share(i), 0)
  const mean = [1, 2].map((k) => labs.reduce((s, l, i) => s + l[k] * share(i), 0) / total)
  const spread = Math.sqrt(labs.reduce((s, l, i) => s + ((l[1] - mean[0]) ** 2 + (l[2] - mean[1]) ** 2) * share(i), 0) / total)
  const k = spread > CHROMA_SPREAD ? CHROMA_SPREAD / spread : 1
  return labs.map(([l, a, b]) => rgbToHex(labToRgb([l, mean[0] + (a - mean[0]) * k, mean[1] + (b - mean[1]) * k])))
}

/**
 * ComfyReel graded the picture toward the palette with a colour-transfer node. Channels take the palette in the prompt (direction);
 * a local grade toward the palette is left out for now, so this passes the build through.
 */
export function withPaletteGrade(built: Built, _palette: Palette | undefined): Built {
  return built
}
