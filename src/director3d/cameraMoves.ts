import type { CameraKey, Interpolation, Vec3 } from './model'

export const CAMERA_MOVES = [
  'orbit', 'orbit720', 'halfArc', 'zoomOrbit', 'pushIn', 'pullOut', 'zoomIn', 'zoomInMedium', 'widePushIn', 'approachTurnLeft', 'mediumToWide',
  'extremeWideToCloseUp', 'pedestalUp', 'craneUp', 'truckRight', 'spiralUp',
  'frontFollow', 'frontFollowWide', 'backFollow', 'backFollowClose', 'sideFollowPushIn', 'wideFollow', 'frontToBackFollow', 'overheadToFollow',
] as const
export type CameraMove = (typeof CAMERA_MOVES)[number]

export const FOLLOW_MOVES: CameraMove[] = ['frontFollow', 'frontFollowWide', 'backFollow', 'backFollowClose', 'sideFollowPushIn', 'wideFollow', 'frontToBackFollow', 'overheadToFollow']

export interface CameraPose { position: Vec3; lookAt: Vec3; fov: number }
export interface Subject { position: Vec3; yaw: number }

const r3 = (n: number) => (Number.isFinite(n) ? Math.round(n * 1000) / 1000 : 0)
const rv = (v: Vec3): Vec3 => ({ x: r3(v.x), y: r3(v.y), z: r3(v.z) })
const sub = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z })
const add = (a: Vec3, b: Vec3): Vec3 => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z })
const mul = (a: Vec3, k: number): Vec3 => ({ x: a.x * k, y: a.y * k, z: a.z * k })
const lerp = (a: number, b: number, k: number) => a + (b - a) * k

const key = (time: number, position: Vec3, lookAt: Vec3, fov: number): CameraKey => ({ time: r3(time), position: rv(position), lookAt: rv(lookAt), fov: r3(fov) })
const dist = (pose: CameraPose) => Math.hypot(...Object.values(sub(pose.position, pose.lookAt)))
const lift = (pose: CameraPose) => Math.max(0.75, 0.35 * dist(pose))
const steps = (n: number) => Array.from({ length: n }, (_, i) => i / Math.max(1, n - 1))

function around(pose: CameraPose, angle: number, rise = 0, scale = 1): Vec3 {
  const d = sub(pose.position, pose.lookAt)
  const r = Math.hypot(d.x, d.z) * scale
  if (r <= 1e-6) return rv({ ...pose.position, y: pose.position.y + rise })
  const a = Math.atan2(d.z, d.x) + angle
  return rv({ x: pose.lookAt.x + Math.cos(a) * r, y: lerp(pose.lookAt.y, pose.position.y, scale) + rise, z: pose.lookAt.z + Math.sin(a) * r })
}

const along = (pose: CameraPose, k: number) => add(pose.lookAt, mul(sub(pose.position, pose.lookAt), k))
const atDistance = (pose: CameraPose, d: number) => along(pose, d / Math.max(dist(pose), 1e-6))

function follow(subject: (t: number) => Subject, start: number, h: number, fov: number, place: (k: number) => { back: number; side: number; height: number }): CameraKey[] {
  const n = Math.max(3, Math.ceil(h / 0.5) + 1)
  return steps(n).map((k) => {
    const time = start + h * k
    const s = subject(time)
    const { back, side, height } = place(k)
    const yaw = (s.yaw * Math.PI) / 180
    const fwd = { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) }
    const right = { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) }
    const position = add(add(s.position, mul(fwd, -back)), add(mul(right, side), { x: 0, y: height, z: 0 }))
    return key(time, position, add(s.position, { x: 0, y: 1.4, z: 0 }), fov)
  })
}

export function cameraMove(
  move: CameraMove,
  pose: CameraPose,
  start: number,
  duration: number,
  subject: (t: number) => Subject,
): { keyframes: CameraKey[]; interpolation: Interpolation; end: number } {
  const h = Math.max(0, duration)
  const p = { position: rv(pose.position), lookAt: rv(pose.lookAt), fov: r3(pose.fov) }
  const pair = (end: Vec3, from = p.position, fovs: [number, number] = [p.fov, p.fov]) => [key(start, from, p.lookAt, fovs[0]), key(start + h, end, p.lookAt, fovs[1])]
  const orbit = (n: number, sweep: number, rise: number, scale = 1) => steps(n).map((k) => key(start + h * k, around(p, sweep * k, rise * k, lerp(1, scale, k)), p.lookAt, p.fov))
  const smooth = (positions: Vec3[]) => steps(positions.length).map((k, i) => key(start + h * k, positions[i], p.lookAt, p.fov))
  const keyframes = (() => {
    switch (move) {
      case 'orbit': return orbit(5, 2 * Math.PI, 0)
      case 'orbit720': return orbit(9, 4 * Math.PI, 0)
      case 'halfArc': return orbit(4, Math.PI, 0)
      case 'zoomOrbit': return orbit(4, Math.PI / 2, 0, 0.6)
      case 'pushIn': return pair(along(p, 0.65))
      case 'pullOut': return pair(along(p, 1.35))
      case 'zoomIn': return pair(along(p, 0.5))
      case 'zoomInMedium': return pair(atDistance(p, 3))
      case 'widePushIn': return pair(along(p, 0.8), along(p, 2.2))
      case 'approachTurnLeft': return orbit(3, Math.PI / 4, 0, 0.6)
      case 'mediumToWide': return pair(along(p, 2), p.position, [p.fov, p.fov + 10])
      case 'extremeWideToCloseUp': return pair(along(p, 0.35), along(p, 3), [Math.min(p.fov + 10, 75), Math.max(p.fov - 15, 25)])
      case 'pedestalUp': return pair({ ...p.position, y: p.position.y + lift(p) })
      case 'craneUp': return smooth([p.position, { ...along(p, 1.08), y: p.position.y + lift(p) }, { ...along(p, 1.15), y: p.position.y + Math.max(1.5, 0.6 * dist(p)) }])
      case 'truckRight': {
        const f = sub(p.lookAt, p.position)
        const len = Math.hypot(f.x, f.z)
        const dir = len <= 1e-6 ? { x: 0, y: 0, z: -1 } : { x: f.x / len, y: 0, z: f.z / len }
        return pair(add(p.position, mul({ x: dir.z, y: 0, z: -dir.x }, lift(p))))
      }
      case 'spiralUp': return orbit(5, 2 * Math.PI, lift(p))
      case 'frontFollow': return follow(subject, start, h, p.fov, () => ({ back: -3.5, side: 0, height: 1.5 }))
      case 'frontFollowWide': return follow(subject, start, h, p.fov, () => ({ back: -7, side: 0, height: 2 }))
      case 'backFollow': return follow(subject, start, h, p.fov, () => ({ back: 3, side: 0, height: 1.6 }))
      case 'backFollowClose': return follow(subject, start, h, p.fov, () => ({ back: 1.4, side: 0.35, height: 1.7 }))
      case 'sideFollowPushIn': return follow(subject, start, h, p.fov, (k) => ({ back: 0, side: lerp(4, 2, k), height: 1.5 }))
      case 'wideFollow': return follow(subject, start, h, p.fov, () => ({ back: -5.5, side: 5.5, height: 3 }))
      case 'frontToBackFollow': return follow(subject, start, h, p.fov, (k) => ({ back: -3.5 * Math.cos(Math.PI * k), side: 3.5 * Math.sin(Math.PI * k), height: 1.6 }))
      case 'overheadToFollow': return follow(subject, start, h, p.fov, (k) => ({ back: lerp(0.3, 3, k), side: 0, height: lerp(8, 1.6, k) }))
    }
  })()
  const linear = keyframes.length === 2
  return { keyframes, interpolation: linear ? 'linear' : 'catmullRom', end: r3(start + h) }
}
