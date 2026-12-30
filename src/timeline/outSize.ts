import { snap } from '../platform/snap'

const LINES = [1080, 2160]

const trimmed = (side: number) => LINES.find((l) => side > l && side <= l * 1.01) ?? side

/** The size a cut is written at: the widest source's shape with its short side at `short`, never above that source's own short side. */
export function cappedSize(widest: [number, number] | null, short: number): [number, number] {
  const [w, h] = widest ?? [1920, 1080]
  const side = Math.min(short, Math.min(w, h))
  return w >= h ? [snap(side * w / h, 2), snap(side, 2)] : [snap(side, 2), snap(side * h / w, 2)]
}

/**
 * The shape of the widest source. Widest, not largest: a cut mixing portrait and landscape keeps the
 * landscape picture and letterboxes the portrait one, instead of turning every clip into a tall crop.
 * A short side only a few lines over 1080/2160 (what encoders pad to) counts as that line count.
 */
export function widestOf(sizes: [number, number][]): [number, number] | null {
  const [widest] = sizes.filter(([w, h]) => w && h).map(([w, h]): [number, number] => (w >= h ? [w, trimmed(h)] : [trimmed(w), h])).sort((a, b) => b[0] - a[0] || b[1] - a[1])
  return widest ?? null
}

/** The size of a picture of aspect `ratio` ('9:16') whose short side is the clips' short side, capped at `short`. */
export function ratioSize(ratio: string, widest: [number, number] | null, short: number): [number, number] | null {
  const [rw, rh] = ratio.split(':').map(Number)
  if (!(rw > 0 && rh > 0)) return null
  const [w, h] = widest ?? [1920, 1080]
  const side = Math.min(short, Math.min(w, h))
  return rw >= rh ? [snap(side * rw / rh, 2), snap(side, 2)] : [snap(side, 2), snap(side * rh / rw, 2)]
}
