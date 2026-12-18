export interface Rect { x: number; y: number; width: number; height: number }

const D2R = Math.PI / 180

/** The frame the original cuts from the viewport for a ratio, 96 px clear at the sides and 224 px clear over and under, centred. */
export function frameIn(w: number, h: number, ratio: number | null): Rect | null {
  if (!ratio || !w || !h) return null
  const most = Math.max(1, h - 224)
  const width = Math.min(Math.max(1, w - 96), most * ratio)
  const height = width / ratio
  return { x: (w - width) / 2, y: (h - height) / 2, width, height }
}

/** The vertical angle seen by `part` px of a view `whole` px tall that spans `fov` degrees. */
export const partFov = (fov: number, part: number, whole: number) => (2 * Math.atan(Math.tan((fov * D2R) / 2) * (part / whole))) / D2R

/**
 * The original spreads a camera's angle over the whole viewport and the frame is a part of it, so a shot with a ratio sees the frame's
 * narrower angle; without a ratio the shot itself spans the camera's angle.
 */
export function shotFov(fov: number, ratio: number | null, w: number, h: number): number {
  const frame = frameIn(w, h, ratio)
  return frame ? partFov(fov, frame.height, h) : fov
}
