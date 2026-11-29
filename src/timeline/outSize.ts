import { snap } from '../platform/snap'

/** The size a cut is written at: the largest source's shape with its short side at `short`, never above that source's own short side. */
export function cappedSize(largest: [number, number] | null, short: number): [number, number] {
  const [w, h] = largest ?? [1920, 1080]
  const side = Math.min(short, Math.min(w, h))
  return w >= h ? [snap(side * w / h, 2), snap(side, 2)] : [snap(side, 2), snap(side * h / w, 2)]
}

export const largestOf = (sizes: [number, number][]): [number, number] | null => sizes.filter(([w, h]) => w && h).sort((a, b) => b[0] * b[1] - a[0] * a[1])[0] ?? null

/** The size of a picture of aspect `ratio` ('9:16') whose short side is the clips' short side, capped at `short`. */
export function ratioSize(ratio: string, largest: [number, number] | null, short: number): [number, number] | null {
  const [rw, rh] = ratio.split(':').map(Number)
  if (!(rw > 0 && rh > 0)) return null
  const [w, h] = largest ?? [1920, 1080]
  const side = Math.min(short, Math.min(w, h))
  return rw >= rh ? [snap(side * rw / rh, 2), snap(side, 2)] : [snap(side, 2), snap(side * rh / rw, 2)]
}
