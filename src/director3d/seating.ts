import type { Character, Prop, PropAssetId, Vec3 } from './model'

const D2R = Math.PI / 180

/**
 * The props people sit on: seat top and seat size (x across, z front to back) at scale 1, matching their meshes in props.ts, and
 * `front`: how far before the prop's centre the hips go. A sofa's base reaches 0.4 m forward, so a body on its middle had its shins
 * inside the base; it sits forward so the knees clear the front edge as on a chair.
 */
export const SEATS: Partial<Record<PropAssetId, { top: number; width: number; depth: number; front: number }>> = {
  chair: { top: 0.48, width: 0.47, depth: 0.47, front: 0 },
  sofa: { top: 0.4, width: 1.8, depth: 0.8, front: 0.17 },
  bench: { top: 0.48, width: 1.6, depth: 0.45, front: 0 },
}


/** Where a character sits on a seat: across its middle, as far forward as the seat asks, facing the seat's front (away from its back). */
export function seatPlace(seat: Prop): { position: Vec3; rotation: Vec3 } {
  const a = seat.rotation.y * D2R
  const forward = (SEATS[seat.assetId]?.front ?? 0) * seat.scale.z * (seat.uniformScale ?? 1)
  return { position: { x: seat.position.x + Math.sin(a) * forward, y: 0, z: seat.position.z + Math.cos(a) * forward }, rotation: { x: 0, y: seat.rotation.y, z: 0 } }
}

/** The height of the seat top under a sitting character, or undefined when it does not sit on one. */
export function seatUnder(ch: Pick<Character, 'pose' | 'position'>, props: Prop[]): number | undefined {
  if (ch.pose !== 'sit') return undefined
  for (const p of props) {
    const seat = SEATS[p.assetId]
    if (!seat || p.visible === false) continue
    const k = p.uniformScale ?? 1
    const [dx, dz, a] = [ch.position.x - p.position.x, ch.position.z - p.position.z, p.rotation.y * D2R]
    const across = dx * Math.cos(a) - dz * Math.sin(a)
    const along = dx * Math.sin(a) + dz * Math.cos(a)
    if (Math.abs(across) <= (seat.width / 2) * p.scale.x * k && Math.abs(along) <= (seat.depth / 2) * p.scale.z * k) return p.position.y + seat.top * p.scale.y * k
  }
  return undefined
}
