import { describe, expect, it } from 'vitest'

import { alignDrag } from './alignGuides'

const box = (x: number, y: number, w = 100, h = 100) => ({ x, y, w, h })

describe('alignDrag', () => {
  it('leaves the box alone when nothing is within reach', () => {
    expect(alignDrag(box(0, 0), [box(300, 300)], 8)).toEqual({ dx: 0, dy: 0, lines: [], held: {} })
  })

  it('snaps left edges together and draws a line over both boxes', () => {
    const r = alignDrag(box(305, 400), [box(300, 0)], 8)
    expect(r.dx).toBe(-5)
    expect(r.dy).toBe(0)
    expect(r.lines).toEqual([{ axis: 'x', at: 300, from: 0, to: 500 }])
  })

  it('snaps a right edge against a left edge', () => {
    expect(alignDrag(box(204, 0), [box(300, 300)], 8).dx).toBe(-4)
  })

  it('snaps centres of boxes of different sizes', () => {
    const r = alignDrag(box(0, 123, 100, 50), [box(300, 100, 200, 100)], 8)
    expect(r.dy).toBe(2)
    expect(r.lines).toEqual([{ axis: 'y', at: 150, from: 0, to: 500 }])
  })

  it('snaps both directions at once', () => {
    const r = alignDrag(box(103, 197), [box(100, 0), box(400, 200)], 8)
    expect([r.dx, r.dy]).toEqual([-3, 3])
    expect(r.lines.map((l) => l.axis)).toEqual(['x', 'y'])
  })

  it('takes the closest line', () => {
    expect(alignDrag(box(6, 0), [box(0, 300), box(10, 600)], 8).dx).toBe(4)
  })

  it('draws the line only to the boxes that share it', () => {
    const r = alignDrag(box(2, 200), [box(0, 0), box(70, 900)], 8)
    expect(r.lines).toEqual([{ axis: 'x', at: 0, from: 0, to: 300 }])
  })

  it('keeps a held line until the box is pulled past the release distance', () => {
    const targets = [box(300, 0)]
    const caught = alignDrag(box(305, 400), targets, 8)
    expect(alignDrag(box(310, 400), targets, 8).dx).toBe(0)
    expect(alignDrag(box(310, 400), targets, 8, caught.held).dx).toBe(-10)
    expect(alignDrag(box(313, 400), targets, 8, caught.held).dx).toBe(0)
  })

  it('reaches further in flow units when the caller widens the reach for a zoomed-out canvas', () => {
    expect(alignDrag(box(30, 400), [box(0, 0, 1000)], 8).dx).toBe(0)
    expect(alignDrag(box(30, 400), [box(0, 0, 1000)], 8 / 0.25).dx).toBe(-30)
  })
})
