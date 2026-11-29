import { describe, expect, it } from 'vitest'

import { layerAbove } from './Popover'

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

describe('layerAbove', () => {
  it('lifts a popover opened from a dialog above the dialog', () => {
    expect(layerAbove(inside('1500'))).toBe(1501)
  })

  it('keeps the popover layer for anchors on the canvas', () => {
    expect(layerAbove(inside('5'))).toBeUndefined()
    expect(layerAbove(null)).toBeUndefined()
  })
})
