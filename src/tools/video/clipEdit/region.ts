/** Pixel work on one frame: masks are Uint8Array of 0 / 1, `w` × `h`, row by row. */
export type Bits = Uint8Array<ArrayBuffer>

/** A changed pixel differs by more than this in one channel after a slight blur: below it lie the codec noise and the editor's colour drift. */
const CHANGE = 22
const BLUR = 3
/** Gaps up to about 25 px inside the changed area are closed, specks below 9 px dropped (at 1344 × 768; scaled with the frame). */
const CLOSE = 12
const OPEN = 4
/** Changed patches smaller than this share of the frame are noise of the editor, not the edit. */
const MIN_PART = 0.004
/** A whole-clip edit that changed more than this share of the frame is pasted back whole. */
export const WHOLE = 0.6
/** A person counts as in front of the edit when the editor changed less than this share of them. */
const KEPT = 0.35
/** The camera moves when the median background change between frames is above this (0–255). */
const STILL = 7

const scale = (w: number, h: number) => Math.sqrt((w * h) / (1344 * 768))

/** Running sum over a window of radius `r` along rows (`horizontal`) or columns. */
function boxPass(src: Float32Array, w: number, h: number, r: number, horizontal: boolean): Float32Array {
  const out = new Float32Array(src.length)
  const [n, m] = horizontal ? [h, w] : [w, h]
  const at = (line: number, i: number) => (horizontal ? line * w + i : i * w + line)
  for (let line = 0; line < n; line++) {
    let sum = 0
    for (let i = -r; i <= r; i++) sum += src[at(line, Math.min(m - 1, Math.max(0, i)))]
    for (let i = 0; i < m; i++) {
      out[at(line, i)] = sum
      sum += src[at(line, Math.min(m - 1, i + r + 1))] - src[at(line, Math.max(0, i - r))]
    }
  }
  return out
}

/** Sum of the square window of radius `r` around each pixel. */
const boxSum = (src: Float32Array, w: number, h: number, r: number) => boxPass(boxPass(src, w, h, r, true), w, h, r, false)

const floats = (bits: Bits) => Float32Array.from(bits)

export function dilate(bits: Bits, w: number, h: number, r: number): Bits {
  if (r <= 0) return bits.slice()
  const s = boxSum(floats(bits), w, h, r)
  return Uint8Array.from(s, (v) => (v > 0.5 ? 1 : 0))
}

function erode(bits: Bits, w: number, h: number, r: number): Bits {
  if (r <= 0) return bits.slice()
  const full = (2 * r + 1) ** 2 - 0.5
  const s = boxSum(floats(bits), w, h, r)
  return Uint8Array.from(s, (v) => (v > full ? 1 : 0))
}

/** Three box blurs of radius `r`, close to a Gaussian. */
function blur(v: Float32Array, w: number, h: number, r: number): Float32Array {
  const k = (2 * r + 1) ** 2
  let out = v
  for (let i = 0; i < 3; i++) out = boxSum(out, w, h, r).map((x) => x / k)
  return out
}

/** Largest per-channel difference of two RGBA frames of the same size. */
function difference(a: Uint8ClampedArray, b: Uint8ClampedArray): Float32Array {
  const out = new Float32Array(a.length / 4)
  for (let p = 0, i = 0; p < out.length; p++, i += 4) out[p] = Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]))
  return out
}

/** Connected parts (4-neighbour) of a mask: a label per pixel (0 = off) and each part's size. */
function parts(bits: Bits, w: number): { labels: Int32Array; sizes: number[] } {
  const labels = new Int32Array(bits.length)
  const sizes = [0]
  const stack: number[] = []
  for (let start = 0; start < bits.length; start++) {
    if (!bits[start] || labels[start]) continue
    const id = sizes.length
    let size = 0
    labels[start] = id
    stack.push(start)
    while (stack.length) {
      const p = stack.pop()!
      size++
      const x = p % w
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < bits.length && bits[q] && !labels[q]) {
          labels[q] = id
          stack.push(q)
        }
      }
    }
    sizes.push(size)
  }
  return { labels, sizes }
}

const coverage = (bits: Bits) => bits.reduce((a, v) => a + v, 0) / Math.max(1, bits.length)

export interface Changed { region: Bits; share: number }

/**
 * The area an edit of one frame changed: where the edited frame differs from the source, closed into whole patches with the specks
 * dropped. With a `hint` (a box or brush the user marked) only the patches that reach into it count: the hint says where, the edit says
 * how far. A box over part of a window view gets the whole view, which every video model would otherwise heal back from the rest of it.
 */
export function changedRegion(source: Uint8ClampedArray, edited: Uint8ClampedArray, w: number, h: number, hint?: Bits): Changed {
  const k = scale(w, h)
  const diff = blur(difference(source, edited), w, h, Math.max(1, Math.round(BLUR * k)))
  let bits = Uint8Array.from(diff, (v) => (v > CHANGE ? 1 : 0))
  bits = erode(dilate(bits, w, h, Math.round(CLOSE * k)), w, h, Math.round(CLOSE * k))
  bits = dilate(erode(bits, w, h, Math.round(OPEN * k)), w, h, Math.round(OPEN * k))
  const { labels, sizes } = parts(bits, w)
  const keep = new Set<number>()
  const touched = new Set<number>()
  if (hint) for (let p = 0; p < labels.length; p++) if (hint[p] && labels[p]) touched.add(labels[p])
  sizes.forEach((size, id) => { if (id && size >= MIN_PART * w * h && (!hint || touched.has(id))) keep.add(id) })
  const region = Uint8Array.from(labels, (id) => (keep.has(id) ? 1 : 0))
  return { region, share: coverage(region) }
}

/** People the edit left alone: the ones in front of the changed area, kept as they are in every frame. */
export function inFront(people: Bits[], edited: Bits): Bits[] {
  return people.filter((p) => {
    let size = 0
    let changed = 0
    for (let i = 0; i < p.length; i++) if (p[i]) { size++; changed += edited[i] }
    return size > 0 && changed / size < KEPT
  })
}

/**
 * The region plus the parts of the people in front that lie inside it, row or column wise: where a head stands in front of a window
 * the editor left it alone, and once the head moves the view behind it must still change. The people are cut out again frame by frame.
 */
export function withFootprint(region: Bits, front: Bits[], w: number, h: number): Bits {
  const out = region.slice()
  if (!front.length) return out
  const rows = Array.from({ length: h }, () => [w, -1])
  const cols = Array.from({ length: w }, () => [h, -1])
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!region[y * w + x]) continue
      rows[y][0] = Math.min(rows[y][0], x)
      rows[y][1] = Math.max(rows[y][1], x)
      cols[x][0] = Math.min(cols[x][0], y)
      cols[x][1] = Math.max(cols[x][1], y)
    }
  }
  for (const person of front) {
    for (let p = 0; p < person.length; p++) {
      if (!person[p]) continue
      const [x, y] = [p % w, Math.floor(p / w)]
      if ((rows[y][0] < x && x < rows[y][1]) || (cols[x][0] < y && y < cols[x][1])) out[p] = 1
    }
  }
  return out
}

/** Grey levels of an RGBA frame. */
export function grey(rgba: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(rgba.length / 4)
  for (let p = 0, i = 0; p < out.length; p++, i += 4) out[p] = (rgba[i] * 77 + rgba[i + 1] * 150 + rgba[i + 2] * 29) >> 8
  return out
}

/**
 * Whether the camera moves: the median change of the background (outside `skip`, e.g. the people and the region) between the reference
 * frame and later ones. People walking change only part of the picture; a moving camera changes nearly all of it.
 */
export function cameraMoves(frames: Uint8Array[], skip?: Bits): boolean {
  const [first, ...rest] = frames
  return rest.some((f) => {
    const d: number[] = []
    for (let i = 0; i < f.length; i++) if (!skip?.[i]) d.push(Math.abs(f[i] - first[i]))
    if (!d.length) return false
    d.sort((a, b) => a - b)
    return d[d.length >> 1] > STILL
  })
}

/** A mask scaled to another size by nearest pixel (for the small frames the motion check uses). */
export function resample(bits: Bits, w: number, h: number, tw: number, th: number): Bits {
  const out = new Uint8Array(tw * th)
  for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) out[y * tw + x] = bits[Math.floor((y * h) / th) * w + Math.floor((x * w) / tw)]
  return out
}
