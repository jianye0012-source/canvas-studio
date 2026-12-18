import { describe, expect, it } from 'vitest'

import { layerAbove, pointPlace } from './Popover'

function inside(zIndex: string) {
  const mask = document.createElement('div')
  mask.style.zIndex = zIndex
  mask.style.position = 'fixed'
  const button = document.createElement('button')
  mask.append(document.createElement('div'))
  mask.firstElementChild!.append(button)
  document.body.append(mask)
  return button
}

describe('pointPlace', () => {
  it('opens a menu up from a point near the bottom of the window', () => {
    expect(pointPlace(300, 900, 200, 120, 1600, 950)).toEqual({ left: 300, top: 780 })
    expect(pointPlace(300, 400, 200, 120, 1600, 950)).toEqual({ left: 300, top: 400 })
  })

  it('keeps a menu inside the window at the edges', () => {
    expect(pointPlace(1550, 400, 200, 120, 1600, 950).left).toBe(1388)
    expect(pointPlace(300, 60, 200, 900, 1600, 950).top).toBe(12)
  })
})

describe('layerAbove', () => {
  it('lifts a popover opened from a dialog above the dialog', () => {
    expect(layerAbove(inside('1500'))).toBe(1501)
  })

  it('keeps the popover layer for anchors on the canvas', () => {
    expect(layerAbove(inside('5'))).toBeUndefined()
    expect(layerAbove(null)).toBeUndefined()
  })
})
