import { describe, expect, it } from 'vitest'

import { boxSelection, DEFAULT_GESTURES, gesturesFrom, LEFT_MOUSE_SETTING, settingValue, WHEEL_SETTING, wheelZoom } from './comfyGestures'

describe('gesturesFrom', () => {
  it('maps the four combinations', () => {
    expect(gesturesFrom('panning', 'zoom')).toEqual({ leftDrag: 'pan', wheel: 'zoom' })
    expect(gesturesFrom('select', 'panning')).toEqual({ leftDrag: 'select', wheel: 'pan' })
    expect(gesturesFrom('select', 'zoom')).toEqual({ leftDrag: 'select', wheel: 'zoom' })
    expect(gesturesFrom('panning', 'panning')).toEqual({ leftDrag: 'pan', wheel: 'pan' })
  })

  it('falls back to drag navigation for unset or unknown values', () => {
    expect(gesturesFrom(null, null)).toEqual(DEFAULT_GESTURES)
    expect(gesturesFrom(undefined, 3)).toEqual(DEFAULT_GESTURES)
    expect(gesturesFrom('Select', { value: 'panning' })).toEqual(DEFAULT_GESTURES)
  })

  it('names the ComfyUI settings', () => {
    expect(LEFT_MOUSE_SETTING).toBe('Comfy.Canvas.LeftMouseClickBehavior')
    expect(WHEEL_SETTING).toBe('Comfy.Canvas.MouseWheelScroll')
  })
})

describe('settingValue', () => {
  it('reads the JSON body', async () => {
    expect(await settingValue(new Response('"select"'))).toBe('select')
    expect(await settingValue(new Response('null'))).toBeNull()
  })

  it('reads a failed or unreadable response as unset', async () => {
    expect(await settingValue(new Response('"select"', { status: 500 }))).toBeNull()
    expect(await settingValue(new Response('<html>'))).toBeNull()
  })
})

describe('wheelZoom', () => {
  const wheel = (deltaY: number, more = {}) => ({ deltaX: 0, deltaY, deltaMode: 0, shiftKey: false, ...more })

  it('zooms in when the wheel turns up and out when it turns down', () => {
    expect(wheelZoom(1, wheel(-100), 0.1, 8)).toBeCloseTo(2 ** 0.2)
    expect(wheelZoom(1, wheel(100), 0.1, 8)).toBeCloseTo(2 ** -0.2)
  })

  it('uses the sideways delta a held Shift produces', () => {
    expect(wheelZoom(1, wheel(0, { deltaX: -100, shiftKey: true }), 0.1, 8)).toBeCloseTo(2 ** 0.2)
    expect(wheelZoom(1, wheel(0, { deltaX: -100 }), 0.1, 8)).toBe(1)
  })

  it('counts line deltas and stays inside the zoom range', () => {
    expect(wheelZoom(1, wheel(-3, { deltaMode: 1 }), 0.1, 8)).toBeCloseTo(2 ** 0.15)
    expect(wheelZoom(7.9, wheel(-500), 0.1, 8)).toBe(8)
    expect(wheelZoom(0.11, wheel(500), 0.1, 8)).toBe(0.1)
  })
})

describe('boxSelection', () => {
  it('adds the boxed nodes to the earlier selection', () => {
    expect([...boxSelection(['a', 'b'], ['b', 'c'], 'add')]).toEqual(['a', 'b', 'c'])
  })

  it('removes the boxed nodes from the earlier selection', () => {
    expect([...boxSelection(['a', 'b'], ['b', 'c'], 'subtract')]).toEqual(['a'])
  })
})
