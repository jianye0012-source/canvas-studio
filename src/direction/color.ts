export type RGB = [number, number, number]
export type HSL = [number, number, number]

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v))

export const isHex = (v: unknown): v is string => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export const rgbToHex = ([r, g, b]: RGB) => `#${[r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')}`

export function rgbToHsl([r, g, b]: RGB): HSL {
  const [rr, gg, bb] = [r / 255, g / 255, b / 255]
  const max = Math.max(rr, gg, bb)
  const min = Math.min(rr, gg, bb)
  const l = (max + min) / 2
  if (max === min) return [0, 0, l]
  const d = max - min
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
  const h = max === rr ? (gg - bb) / d + (gg < bb ? 6 : 0) : max === gg ? (bb - rr) / d + 2 : (rr - gg) / d + 4
  return [h * 60, s, l]
}

function hslToRgb([h, s, l]: HSL): RGB {
  const hue = ((h % 360) + 360) % 360 / 360
  if (s === 0) return [l * 255, l * 255, l * 255]
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const f = (t: number) => {
    const x = t < 0 ? t + 1 : t > 1 ? t - 1 : t
    if (x < 1 / 6) return p + (q - p) * 6 * x
    if (x < 1 / 2) return q
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6
    return p
  }
  return [f(hue + 1 / 3) * 255, f(hue) * 255, f(hue - 1 / 3) * 255]
}

export const hslHex = (h: number, s: number, l: number) => rgbToHex(hslToRgb([h, clamp(s), clamp(l)]))

export type Lab = [number, number, number]

const WHITE = [0.95047, 1, 1.08883]
const toLinear = (v: number) => (v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92)
const toGamma = (v: number) => (v > 0.0031308 ? 1.055 * v ** (1 / 2.4) - 0.055 : 12.92 * v)
const labF = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
const labInv = (t: number) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787)

export function rgbToLab(rgb: RGB): Lab {
  const [r, g, b] = rgb.map((v) => toLinear(v / 255))
  const xyz = [0.4124 * r + 0.3576 * g + 0.1805 * b, 0.2126 * r + 0.7152 * g + 0.0722 * b, 0.0193 * r + 0.1192 * g + 0.9505 * b]
  const [x, y, z] = xyz.map((v, i) => labF(v / WHITE[i]))
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

export function labToRgb([l, a, b]: Lab): RGB {
  const fy = (l + 16) / 116
  const [x, y, z] = [labInv(fy + a / 500) * WHITE[0], labInv(fy) * WHITE[1], labInv(fy - b / 200) * WHITE[2]]
  const lin = [3.2406 * x - 1.5372 * y - 0.4986 * z, -0.9689 * x + 1.8758 * y + 0.0415 * z, 0.0557 * x - 0.204 * y + 1.057 * z]
  return lin.map((v) => clamp(toGamma(v)) * 255) as RGB
}

const NAMES: [string, RGB][] = [
  ['black', [12, 12, 12]], ['charcoal', [52, 56, 60]], ['slate grey', [96, 104, 110]], ['grey', [140, 140, 140]], ['silver', [196, 196, 196]],
  ['white', [255, 255, 255]], ['off-white', [242, 240, 232]], ['ivory', [250, 246, 226]], ['beige', [226, 210, 178]], ['sand', [204, 178, 130]], ['tan', [176, 136, 92]],
  ['brown', [118, 76, 46]], ['dark brown', [62, 38, 22]], ['rust', [168, 70, 34]], ['maroon', [100, 18, 24]], ['wine red', [126, 30, 52]],
  ['crimson', [200, 24, 52]], ['red', [222, 50, 40]], ['coral', [244, 120, 96]], ['salmon pink', [242, 150, 130]], ['burnt orange', [200, 88, 20]],
  ['orange', [244, 140, 24]], ['amber', [240, 180, 40]], ['gold', [212, 168, 60]], ['mustard', [206, 166, 30]], ['yellow', [246, 214, 40]],
  ['pale yellow', [248, 236, 160]], ['olive', [110, 112, 48]], ['moss green', [70, 100, 60]], ['forest green', [28, 70, 40]], ['green', [60, 160, 70]],
  ['lime', [160, 210, 60]], ['mint', [170, 226, 190]], ['sage', [150, 170, 130]], ['teal', [20, 120, 120]], ['dark teal', [12, 64, 72]],
  ['turquoise', [60, 200, 196]], ['cyan', [20, 210, 236]], ['sky blue', [120, 180, 230]], ['pale blue', [200, 222, 240]],
  ['powder blue', [168, 200, 226]], ['ice white', [232, 242, 250]], ['steel blue', [80, 130, 175]], ['denim blue', [36, 78, 120]],
  ['blue', [36, 80, 210]], ['navy', [16, 30, 80]], ['midnight blue', [10, 14, 40]], ['indigo', [70, 30, 140]], ['violet', [130, 70, 220]],
  ['purple', [120, 40, 140]], ['aubergine', [44, 26, 62]], ['lavender', [196, 176, 226]], ['plum', [90, 40, 90]], ['magenta', [220, 30, 150]], ['hot pink', [250, 60, 130]],
  ['pink', [246, 180, 196]], ['blush', [230, 186, 180]], ['peach', [250, 200, 160]], ['dusty rose', [192, 120, 132]],
]

export function colorName(hex: string): string {
  const [r, g, b] = hexToRgb(hex)
  let best = NAMES[0][0]
  let min = Infinity
  for (const [name, [r2, g2, b2]] of NAMES) {
    const mean = (r + r2) / 2
    const d = (2 + mean / 256) * (r - r2) ** 2 + 4 * (g - g2) ** 2 + (2 + (255 - mean) / 256) * (b - b2) ** 2
    if (d < min) [min, best] = [d, name]
  }
  return best
}

export const HARMONIES = ['complementary', 'analogous', 'triadic', 'split', 'monochrome'] as const

export type Harmony = typeof HARMONIES[number]

const OFFSETS: Record<Harmony, [number, number, number][]> = {
  complementary: [[0, 1, 0], [0, 0.55, 0.22], [180, 1, 0], [180, 0.6, -0.2], [0, 0.25, -0.34]],
  analogous: [[0, 1, 0], [-30, 0.9, 0.1], [30, 0.9, -0.1], [-15, 0.5, 0.28], [15, 0.6, -0.3]],
  triadic: [[0, 1, 0], [120, 0.9, 0], [240, 0.9, 0], [0, 0.4, 0.3], [120, 0.5, -0.3]],
  split: [[0, 1, 0], [150, 0.9, 0], [210, 0.9, 0], [0, 0.45, 0.28], [0, 0.6, -0.3]],
  monochrome: [[0, 1, -0.3], [0, 1, -0.15], [0, 1, 0], [0, 0.8, 0.18], [0, 0.6, 0.34]],
}

export const harmonyAngles = (rule: Harmony) => [...new Set(OFFSETS[rule].map(([dh]) => dh))]

export function harmony(base: string, rule: Harmony): string[] {
  const [h, s, l] = rgbToHsl(hexToRgb(base))
  return OFFSETS[rule].map(([dh, ds, dl]) => hslHex(h + dh, s * ds, clamp(l + dl, 0.06, 0.94)))
}

export interface Swatch { color: string; share: number }

export function extractPalette(pixels: ArrayLike<number>, k = 5, iterations = 14): Swatch[] {
  const points: RGB[] = []
  for (let i = 0; i + 3 < pixels.length; i += 4) if (pixels[i + 3] > 127) points.push([pixels[i], pixels[i + 1], pixels[i + 2]])
  if (!points.length) return []
  const dist = (a: RGB, b: RGB) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2
  const centers: RGB[] = [points[Math.floor(points.length / 2)]]
  while (centers.length < k) {
    let far = points[0]
    let best = -1
    for (const p of points) {
      const d = Math.min(...centers.map((c) => dist(p, c)))
      if (d > best) [best, far] = [d, p]
    }
    if (best <= 0) break
    centers.push(far)
  }
  const owner: number[] = Array.from({ length: points.length }, () => 0)
  for (let it = 0; it < iterations; it++) {
    const sums = centers.map(() => [0, 0, 0, 0])
    points.forEach((p, i) => {
      let at = 0
      let min = Infinity
      centers.forEach((c, j) => {
        const d = dist(p, c)
        if (d < min) [min, at] = [d, j]
      })
      owner[i] = at
      const s = sums[at]
      s[0] += p[0]
      s[1] += p[1]
      s[2] += p[2]
      s[3]++
    })
    sums.forEach((s, j) => { if (s[3]) centers[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]] })
  }
  const counts = centers.map((_, j) => owner.filter((o) => o === j).length)
  return centers.map((c, j) => ({ color: rgbToHex(c), share: counts[j] / points.length }))
    .filter((s) => s.share > 0)
    .sort((a, b) => b.share - a.share)
}
