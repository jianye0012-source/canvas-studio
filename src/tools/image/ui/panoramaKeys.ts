export interface PanoView { yaw: number; pitch: number; fov: number }

const STEP = 3
const ZOOM = 3
const MOVES: Record<string, [yaw: number, pitch: number, fov: number]> = {
  a: [-STEP, 0, 0], arrowleft: [-STEP, 0, 0],
  d: [STEP, 0, 0], arrowright: [STEP, 0, 0],
  w: [0, STEP, 0], arrowup: [0, STEP, 0],
  s: [0, -STEP, 0], arrowdown: [0, -STEP, 0],
  q: [0, 0, -ZOOM], '=': [0, 0, -ZOOM], '+': [0, 0, -ZOOM],
  e: [0, 0, ZOOM], '-': [0, 0, ZOOM],
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))

export function keyMove(view: PanoView, key: string, fast: boolean, minFov: number, maxFov: number): PanoView | null {
  const move = MOVES[key.toLowerCase()]
  if (!move) return null
  const k = fast ? 3 : 1
  const turn = (view.fov / 60) * k
  return {
    yaw: view.yaw + move[0] * turn,
    pitch: clamp(view.pitch + move[1] * turn, -89, 89),
    fov: clamp(view.fov + move[2] * k, minFov, maxFov),
  }
}
