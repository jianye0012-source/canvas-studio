import { existsSync } from 'node:fs'
import { join } from 'node:path'

import type { Ctx } from '../context'
import type { RunCtl } from '../channels/protocol'
import { ffmpeg } from '../media'

/**
 * Panorama to 3D space: a depth estimate of the equirectangular image (bundled Depth Anything V2 Small on the CPU, or a depth
 * map a channel model made) turned into a textured sphere whose radius follows the depth, written as a GLB with the camera
 * at the origin. The 3D director scales it so the floor sits at eye height below the camera.
 */

export const DEPTH_MODEL = 'depth-anything-v2-small-q8.onnx'

/** The depth grid the model sees: 1036 x 518, padded left and right with the wrapped image so the seam gets context. */
const CORE = 1036
const H = 518
const PAD = 140
const W = CORE + 2 * PAD
const MEAN = [0.485, 0.456, 0.406]
const STD = [0.229, 0.224, 0.225]

/** Mesh resolution (quads around and from pole to pole) and the farthest distance, in camera heights. */
const GRID_W = 512
const GRID_H = 256
const FAR = 60
const NEAR = 0.3

export interface DepthMap { data: Float32Array; width: number; height: number }

let session: Promise<{ ort: any; s: any }> | null = null

export function depthModelPath(ctx: Ctx): string | null {
  for (const dir of [join(ctx.paths.data, 'models'), ctx.paths.models]) {
    const p = join(dir, DEPTH_MODEL)
    if (existsSync(p)) return p
  }
  return null
}

async function loadSession(ctx: Ctx) {
  const path = depthModelPath(ctx)
  if (!path) throw new Error(`没有找到内置深度模型 ${DEPTH_MODEL}，请重新安装应用，或在“默认模型 → 深度”里选一个渠道模型`)
  // require where it exists (the Electron main bundle, the standalone bundle): native modules load from app.asar.unpacked that way
  const mod: any = typeof require === 'function' ? require('onnxruntime-node') : await import('onnxruntime-node')
  const ort = mod.InferenceSession ? mod : mod.default
  const s = await ort.InferenceSession.create(path, { graphOptimizationLevel: 'all', executionProviders: ['cpu'] })
  return { ort, s }
}

/** Relative inverse depth (larger is nearer) of an equirectangular panorama, from the bundled model. */
export async function estimateDisparity(ctx: Ctx, path: string, run: RunCtl): Promise<DepthMap> {
  const rgb = (await ffmpeg(['-i', path, '-vf', `scale=${CORE}:${H}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { signal: run.signal })).stdout
  if (rgb.length < CORE * H * 3) throw new Error('无法读取全景图')
  const x = new Float32Array(3 * W * H)
  for (let y = 0; y < H; y++) {
    for (let i = 0; i < W; i++) {
      const k = (y * CORE + ((i - PAD + CORE) % CORE)) * 3
      for (let c = 0; c < 3; c++) x[c * W * H + y * W + i] = (rgb[k + c] / 255 - MEAN[c]) / STD[c]
    }
  }
  session ??= loadSession(ctx).catch((e) => { session = null; throw e })
  const { ort, s } = await session
  if (run.signal.aborted) throw new Error('已取消')
  const result = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, H, W]) })
  const raw = result[s.outputNames[0]].data as Float32Array
  const data = new Float32Array(CORE * H)
  for (let y = 0; y < H; y++) data.set(raw.subarray(y * W + PAD, y * W + PAD + CORE), y * CORE)
  return { data, width: CORE, height: H }
}

/**
 * The better estimate: the panorama cut into ten ordinary perspective views (eight around, one up, one down, 100 degree field
 * of view, overlapping), each run through the model the way it was trained, then put back together. Each view's output is
 * inverse depth up to its own scale and shift; those twenty numbers are solved together so the views agree where they
 * overlap and the floor lies one camera height below (furniture on the floor is dropped as outliers), then the views are
 * blended into distance along every ray of the panorama, in camera heights.
 */
const VIEW = 518
const VIEW_FOV = (100 * Math.PI) / 180
type V3 = [number, number, number]
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (a: V3): V3 => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l] }
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

interface View { f: V3; r: V3; u: V3 }

function views(): View[] {
  const out: View[] = []
  for (let k = 0; k < 8; k++) {
    const yaw = (k * Math.PI) / 4
    const f: V3 = [Math.cos(yaw), 0, Math.sin(yaw)]
    const r = norm(cross(f, [0, 1, 0]))
    out.push({ f, r, u: cross(r, f) })
  }
  for (const y of [1, -1]) {
    const f: V3 = [0, y, 0]
    const r: V3 = [0, 0, 1]
    out.push({ f, r, u: cross(r, f) })
  }
  return out
}

const FOCAL = VIEW / 2 / Math.tan(VIEW_FOV / 2)

/** The panorama direction of a pixel: the same (u, v) to direction mapping the mesh uses. */
const dirOf = (u: number, v: number): V3 => {
  const th = Math.PI * v
  const ph = 2 * Math.PI * u
  return [Math.cos(ph) * Math.sin(th), Math.cos(th), Math.sin(ph) * Math.sin(th)]
}

/** Where a direction lands in a view: pixel position and the cosine to the view axis, or null outside it. */
function project(v: View, d: V3): [number, number, number] | null {
  const z = dot(d, v.f)
  if (z <= 0.05) return null
  const x = (dot(d, v.r) / z) * FOCAL + VIEW / 2
  const y = (-dot(d, v.u) / z) * FOCAL + VIEW / 2
  if (x < 0 || y < 0 || x > VIEW - 1 || y > VIEW - 1) return null
  return [x, y, z]
}

function bilinear(img: Float32Array, w: number, h: number, x: number, y: number): number {
  const x0 = Math.min(w - 2, Math.floor(x))
  const y0 = Math.min(h - 2, Math.floor(y))
  const tx = x - x0
  const ty = y - y0
  const i = y0 * w + x0
  return (img[i] * (1 - tx) + img[i + 1] * tx) * (1 - ty) + (img[i + w] * (1 - tx) + img[i + w + 1] * tx) * ty
}

/** Solves A x = b for a small dense system (Gaussian elimination with partial pivoting). */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((row, i) => [...row, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const k = M[r][c] / M[c][c]
      for (let j = c; j <= n; j++) M[r][j] -= k * M[c][j]
    }
  }
  return M.map((row, i) => row[n] / row[i])
}

export async function estimateDistance(ctx: Ctx, path: string, run: RunCtl): Promise<DepthMap> {
  const PW = 2048
  const PH = 1024
  const rgb = (await ffmpeg(['-i', path, '-vf', `scale=${PW}:${PH}:flags=area`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'], { signal: run.signal })).stdout
  if (rgb.length < PW * PH * 3) throw new Error('无法读取全景图')
  session ??= loadSession(ctx).catch((e) => { session = null; throw e })
  const { ort, s } = await session
  const vs = views()
  const disp: Float32Array[] = []
  for (const [n, v] of vs.entries()) {
    if (run.signal.aborted) throw new Error('已取消')
    const x = new Float32Array(3 * VIEW * VIEW)
    for (let py = 0; py < VIEW; py++) {
      for (let px = 0; px < VIEW; px++) {
        const xn = (px + 0.5 - VIEW / 2) / FOCAL
        const yn = -(py + 0.5 - VIEW / 2) / FOCAL
        const d = norm([v.f[0] + v.r[0] * xn + v.u[0] * yn, v.f[1] + v.r[1] * xn + v.u[1] * yn, v.f[2] + v.r[2] * xn + v.u[2] * yn])
        const ph = (Math.atan2(d[2], d[0]) + 2 * Math.PI) % (2 * Math.PI)
        const th = Math.acos(Math.max(-1, Math.min(1, d[1])))
        const sx = Math.min(PW - 1, Math.floor((ph / (2 * Math.PI)) * PW))
        const sy = Math.min(PH - 1, Math.floor((th / Math.PI) * PH))
        const k = (sy * PW + sx) * 3
        for (let c = 0; c < 3; c++) x[c * VIEW * VIEW + py * VIEW + px] = (rgb[k + c] / 255 - MEAN[c]) / STD[c]
      }
    }
    const result = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, VIEW, VIEW]) })
    disp.push(Float32Array.from(result[s.outputNames[0]].data as Float32Array))
    run.progress(0.05 + (0.45 * (n + 1)) / vs.length, '估计深度')
  }

  // samples on a coarse grid of the sphere: which views see each direction, their output there and the cosine to their axis
  const GW = 256
  const GH = 128
  type Hit = { i: number; d: number; c: number }
  const cells: { hits: Hit[]; below: number }[] = []
  for (let gy = 0; gy < GH; gy++) {
    for (let gx = 0; gx < GW; gx++) {
      const dir = dirOf((gx + 0.5) / GW, (gy + 0.5) / GH)
      const hits: Hit[] = []
      for (const [i, v] of vs.entries()) {
        const p = project(v, dir)
        if (p) hits.push({ i, d: bilinear(disp[i], VIEW, VIEW, p[0], p[1]), c: p[2] })
      }
      cells.push({ hits, below: -dir[1] })
    }
  }
  // unknowns a_i, b_i per view: inverse ray distance = c * (a_i * d + b_i)
  const n = vs.length * 2
  const floor = cells.filter((cell) => cell.below > Math.sin((35 * Math.PI) / 180) && cell.below < Math.sin((72 * Math.PI) / 180))
  let keep = new Set(floor.flatMap((cell) => cell.hits.map((h) => `${floor.indexOf(cell)}:${h.i}`)))
  let ab: number[] | null = null
  for (let pass = 0; pass < 4; pass++) {
    const A = Array.from({ length: n }, () => new Array(n).fill(0))
    const b = new Array(n).fill(0)
    const addRow = (coef: [number, number][], rhs: number, w: number) => {
      for (const [ci, cv] of coef) {
        for (const [cj, cw] of coef) A[ci][cj] += w * cv * cw
        b[ci] += w * cv * rhs
      }
    }
    for (const cell of cells) {
      for (let p = 0; p < cell.hits.length; p++) {
        for (let q = p + 1; q < cell.hits.length; q++) {
          const h = cell.hits[p]
          const g = cell.hits[q]
          addRow([[2 * h.i, h.c * h.d], [2 * h.i + 1, h.c], [2 * g.i, -g.c * g.d], [2 * g.i + 1, -g.c]], 0, 1)
        }
      }
    }
    floor.forEach((cell, k) => {
      for (const h of cell.hits) if (keep.has(`${k}:${h.i}`)) addRow([[2 * h.i, h.c * h.d], [2 * h.i + 1, h.c]], cell.below, 4)
    })
    for (let i = 0; i < n; i++) A[i][i] += 1e-6
    ab = solve(A, b)
    if (!ab) break
    const res = floor.flatMap((cell, k) => cell.hits.map((h) => ({ key: `${k}:${h.i}`, e: Math.abs(h.c * (ab![2 * h.i] * h.d + ab![2 * h.i + 1]) - cell.below) })))
    res.sort((p, q) => p.e - q.e)
    keep = new Set(res.slice(0, Math.floor(res.length * 0.7)).map((r) => r.key))
  }
  if (!ab || vs.some((_, i) => !(ab![2 * i] > 0))) return { data: toDistance(await estimateDisparity(ctx, path, run)), width: CORE, height: H }

  // blend the views into distance per pixel of the output grid, each view fading out towards its edges
  const out = new Float32Array(CORE * H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < CORE; x++) {
      const dir = dirOf((x + 0.5) / CORE, (y + 0.5) / H)
      let sum = 0
      let wsum = 0
      for (const [i, v] of vs.entries()) {
        const p = project(v, dir)
        if (!p) continue
        const edge = Math.min(p[0], p[1], VIEW - 1 - p[0], VIEW - 1 - p[1]) / (VIEW / 2)
        const w = edge * edge + 1e-4
        sum += w * p[2] * (ab[2 * i] * bilinear(disp[i], VIEW, VIEW, p[0], p[1]) + ab[2 * i + 1])
        wsum += w
      }
      const inv = wsum ? sum / wsum : 0
      out[y * CORE + x] = Math.min(FAR, Math.max(NEAR, inv > 1 / FAR ? 1 / inv : FAR))
    }
  }
  return { data: out, width: CORE, height: H }
}

/** A depth picture from a channel model, read as values from 0 to 1 on the same grid. */
export async function readDepthImage(path: string, run: RunCtl): Promise<DepthMap> {
  const raw = (await ffmpeg(['-i', path, '-vf', `scale=${CORE}:${H}:flags=bilinear,format=gray16le`, '-frames:v', '1', '-f', 'rawvideo', '-pix_fmt', 'gray16le', 'pipe:1'], { signal: run.signal })).stdout
  if (raw.length < CORE * H * 2) throw new Error('无法读取深度图')
  const data = new Float32Array(CORE * H)
  for (let i = 0; i < data.length; i++) data[i] = raw.readUInt16LE(i * 2) / 65535
  return { data, width: CORE, height: H }
}

const bandMean = (m: DepthMap, from: number, to: number) => {
  let sum = 0
  let n = 0
  for (let y = Math.floor(m.height * from); y < Math.floor(m.height * to); y++) for (let x = 0; x < m.width; x++) { sum += m.data[y * m.width + x]; n++ }
  return sum / Math.max(1, n)
}

/**
 * Depth pictures differ: Depth Anything paints near things bright, others paint distance. The floor just below the camera is
 * the nearest thing in almost every panorama, so whichever way the bottom of the picture leans tells them apart.
 */
export function asDisparity(m: DepthMap): DepthMap {
  if (bandMean(m, 0.85, 0.95) >= bandMean(m, 0.45, 0.55)) return m
  let lo = Infinity
  let hi = -Infinity
  for (const v of m.data) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
  const span = hi - lo || 1
  return { ...m, data: m.data.map((v) => 1 / ((v - lo) / span + 0.05)) }
}

const median = (a: number[]) => {
  if (!a.length) return NaN
  const s = [...a].sort((x, y) => x - y)
  return s[Math.floor(s.length / 2)]
}

/**
 * Distance along each pixel's ray, in camera heights. The model's output is inverse depth up to an unknown scale and shift;
 * both are fitted on the floor band (30 to 60 degrees below the horizon), where a flat floor one camera height down is at
 * distance 1 / sin(angle below the horizon). Furniture standing in that band is dropped as outliers.
 */
export function toDistance(m: DepthMap): Float32Array {
  const { data, width, height } = m
  const xs: number[] = []
  const ys: number[] = []
  for (let y = Math.floor(height * (2 / 3)); y < Math.floor(height * (5 / 6)); y += 2) {
    const below = Math.sin(Math.PI * ((y + 0.5) / height) - Math.PI / 2)
    for (let x = 0; x < width; x += 2) { xs.push(data[y * width + x]); ys.push(below) }
  }
  let keep = xs.map((_, i) => i)
  let a = NaN
  let b = NaN
  for (let pass = 0; pass < 4; pass++) {
    const n = keep.length
    let sx = 0, sy = 0, sxx = 0, sxy = 0
    for (const i of keep) { sx += xs[i]; sy += ys[i]; sxx += xs[i] * xs[i]; sxy += xs[i] * ys[i] }
    const den = n * sxx - sx * sx
    if (!n || Math.abs(den) < 1e-12) break
    a = (n * sxy - sx * sy) / den
    b = (sy - a * sx) / n
    const res = keep.map((i) => ({ i, e: Math.abs(a * xs[i] + b - ys[i]) })).sort((p, q) => p.e - q.e)
    keep = res.slice(0, Math.max(16, Math.floor(res.length * 0.75))).map((r) => r.i)
  }
  let lo = Infinity
  let hi = -Infinity
  for (const v of data) { lo = Math.min(lo, v); hi = Math.max(hi, v) }
  const fitted = Number.isFinite(a) && a > 0
  const inv = (v: number) => (fitted ? a * v + b : ((v - lo) / (hi - lo || 1)) * (1 - 1 / 30) + 1 / 30)
  const r = new Float32Array(data.length)
  for (let i = 0; i < data.length; i++) {
    const k = inv(data[i])
    r[i] = Math.min(FAR, Math.max(NEAR, k > 1 / FAR ? 1 / k : FAR))
  }
  // near the poles the equirectangular picture is stretched and the estimate is noisy: ease each row into its median
  const pole = Math.round(height * (12 / 180))
  for (const [from, step] of [[0, 1], [height - 1, -1]] as const) {
    const edge = from + step * pole
    const ref = median(Array.from(r.subarray(edge * width, edge * width + width)))
    for (let k = 0; k < pole; k++) {
      const y = from + step * k
      const w = k / pole
      for (let x = 0; x < width; x++) r[y * width + x] = w * r[y * width + x] + (1 - w) * ref
    }
  }
  return r
}

function sample(r: Float32Array, width: number, height: number, u: number, v: number): number {
  const fx = u * width - 0.5
  const fy = Math.min(height - 1, Math.max(0, v * height - 0.5))
  const x0 = Math.floor(fx)
  const y0 = Math.floor(fy)
  const tx = fx - x0
  const ty = fy - y0
  const at = (x: number, y: number) => r[Math.min(height - 1, y) * width + (((x % width) + width) % width)]
  return (at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty
}

/**
 * The textured mesh: vertex (u, v) of the picture looks along the same direction the 3D director's panorama sky shows it
 * (three.js SphereGeometry, mirrored so it is seen from inside), at the estimated distance.
 */
export function panoMesh(r: Float32Array, width: number, height: number) {
  const cols = GRID_W + 1
  const positions = new Float32Array(cols * (GRID_H + 1) * 3)
  const uvs = new Float32Array(cols * (GRID_H + 1) * 2)
  for (let j = 0; j <= GRID_H; j++) {
    const v = j / GRID_H
    const theta = Math.PI * v
    for (let i = 0; i <= GRID_W; i++) {
      const u = i / GRID_W
      const phi = 2 * Math.PI * u
      const d = sample(r, width, height, u, v)
      const k = j * cols + i
      positions[k * 3] = Math.cos(phi) * Math.sin(theta) * d
      positions[k * 3 + 1] = Math.cos(theta) * d
      positions[k * 3 + 2] = Math.sin(phi) * Math.sin(theta) * d
      uvs[k * 2] = u
      uvs[k * 2 + 1] = v
    }
  }
  const indices = new Uint32Array(GRID_W * GRID_H * 6)
  let n = 0
  for (let j = 0; j < GRID_H; j++) {
    for (let i = 0; i < GRID_W; i++) {
      const a = j * cols + i
      const c = a + cols
      indices.set([a, c, a + 1, a + 1, c, c + 1], n)
      n += 6
    }
  }
  return { positions, uvs, indices }
}

/** A binary glTF with one unlit, double-sided, textured mesh. */
export function writeGlb(mesh: { positions: Float32Array; uvs: Float32Array; indices: Uint32Array }, jpeg: Buffer): Buffer {
  const parts: Buffer[] = []
  const views: { buffer: number; byteOffset: number; byteLength: number; target?: number }[] = []
  let offset = 0
  const add = (b: Buffer, target?: number) => {
    const pad = (4 - (b.length % 4)) % 4
    views.push({ buffer: 0, byteOffset: offset, byteLength: b.length, ...(target ? { target } : {}) })
    parts.push(b, Buffer.alloc(pad))
    offset += b.length + pad
    return views.length - 1
  }
  const bytes = (a: Float32Array | Uint32Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
  const pos = add(bytes(mesh.positions), 34962)
  const uv = add(bytes(mesh.uvs), 34962)
  const idx = add(bytes(mesh.indices), 34963)
  const img = add(jpeg)
  const min = [Infinity, Infinity, Infinity]
  const max = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < mesh.positions.length; i++) {
    min[i % 3] = Math.min(min[i % 3], mesh.positions[i])
    max[i % 3] = Math.max(max[i % 3], mesh.positions[i])
  }
  const gltf = {
    asset: { version: '2.0', generator: 'Canvas Studio pano3d' },
    extensionsUsed: ['KHR_materials_unlit'],
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0, name: 'PanoramaSpace' }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0, TEXCOORD_0: 1 }, indices: 2, material: 0 }] }],
    materials: [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 1 }, doubleSided: true, extensions: { KHR_materials_unlit: {} } }],
    textures: [{ source: 0, sampler: 0 }],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
    images: [{ bufferView: img, mimeType: 'image/jpeg' }],
    accessors: [
      { bufferView: pos, componentType: 5126, count: mesh.positions.length / 3, type: 'VEC3', min, max },
      { bufferView: uv, componentType: 5126, count: mesh.uvs.length / 2, type: 'VEC2' },
      { bufferView: idx, componentType: 5125, count: mesh.indices.length, type: 'SCALAR' },
    ],
    bufferViews: views,
    buffers: [{ byteLength: offset }],
  }
  let json = Buffer.from(JSON.stringify(gltf))
  json = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)])
  const bin = Buffer.concat(parts)
  const header = Buffer.alloc(12)
  header.writeUInt32LE(0x46546c67, 0)
  header.writeUInt32LE(2, 4)
  header.writeUInt32LE(12 + 8 + json.length + 8 + bin.length, 8)
  const chunk = (b: Buffer, type: number) => {
    const h = Buffer.alloc(8)
    h.writeUInt32LE(b.length, 0)
    h.writeUInt32LE(type, 4)
    return Buffer.concat([h, b])
  }
  return Buffer.concat([header, chunk(json, 0x4e4f534a), chunk(bin, 0x004e4942)])
}

/** The panorama as the mesh's texture: at most 4096 wide, JPEG. */
export async function panoTexture(path: string, run: RunCtl): Promise<Buffer> {
  return (await ffmpeg(['-i', path, '-vf', "scale='min(4096,iw)':-2:flags=area", '-frames:v', '1', '-q:v', '3', '-f', 'image2', '-c:v', 'mjpeg', 'pipe:1'], { signal: run.signal })).stdout
}

/** The whole step: depth (bundled model, or a depth picture made by a channel model) to a GLB buffer. */
export async function panoramaGlb(ctx: Ctx, pano: string, depthImage: string | null, run: RunCtl): Promise<Buffer> {
  run.progress(0.05, depthImage ? '读取深度图' : '估计深度')
  let dist: DepthMap
  if (depthImage) {
    const m = asDisparity(await readDepthImage(depthImage, run))
    dist = { data: toDistance(m), width: m.width, height: m.height }
  } else dist = await estimateDistance(ctx, pano, run)
  run.progress(0.6, '生成网格')
  const mesh = panoMesh(dist.data, dist.width, dist.height)
  const jpeg = await panoTexture(pano, run)
  run.progress(0.85, '写入模型')
  return writeGlb(mesh, jpeg)
}
