export const LEFT_MOUSE_SETTING = 'Comfy.Canvas.LeftMouseClickBehavior'
export const WHEEL_SETTING = 'Comfy.Canvas.MouseWheelScroll'

export interface Gestures { leftDrag: 'pan' | 'select'; wheel: 'zoom' | 'pan' }

export const DEFAULT_GESTURES: Gestures = { leftDrag: 'pan', wheel: 'zoom' }

export function gesturesFrom(left: unknown, wheel: unknown): Gestures {
  return { leftDrag: left === 'select' ? 'select' : 'pan', wheel: wheel === 'panning' ? 'pan' : 'zoom' }
}

export async function settingValue(res: { ok: boolean; json: () => Promise<unknown> }): Promise<unknown> {
  if (!res.ok) return null
  return res.json().catch(() => null)
}

export function wheelZoom(zoom: number, e: { deltaX: number; deltaY: number; deltaMode: number; shiftKey: boolean }, min: number, max: number): number {
  const delta = e.deltaY || (e.shiftKey ? e.deltaX : 0)
  const next = zoom * 2 ** (-delta * (e.deltaMode === 1 ? 0.05 : e.deltaMode ? 1 : 0.002))
  return Math.max(min, Math.min(max, next))
}

export function boxSelection(before: Iterable<string>, boxed: Iterable<string>, mode: 'add' | 'subtract'): Set<string> {
  const out = new Set(before)
  for (const id of boxed) mode === 'add' ? out.add(id) : out.delete(id)
  return out
}
