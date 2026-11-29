import { describe, expect, it } from 'vitest'

import { cullEdges, cullNodes, flips, overlaps, viewBox, placeholderLod } from './cull'

const box = (x: number, y: number, w = 100, h = 100) => ({ x, y, w, h })

describe('viewBox', () => {
  it('maps the screen to flow coordinates with a margin on each side', () => {
    expect(viewBox([0, 0, 1], 1000, 500, 0)).toEqual({ x: 0, y: 0, w: 1000, h: 500 })
    expect(viewBox([-200, 100, 2], 1000, 500, 0)).toEqual({ x: 100, y: -50, w: 500, h: 250 })
    expect(viewBox([0, 0, 1], 1000, 500, 0.25)).toEqual({ x: -250, y: -125, w: 1500, h: 750 })
  })
})

describe('cullNodes', () => {
  const view = viewBox([0, 0, 1], 1000, 800, 0)
  it('hides measured nodes outside the view and keeps the rest', () => {
    const hidden = cullNodes([
      { id: 'in', box: box(10, 10) },
      { id: 'edge', box: box(950, 750) },
      { id: 'right', box: box(1200, 10) },
      { id: 'above', box: box(10, -300) },
    ], view)
    expect([...hidden].sort()).toEqual(['above', 'right'])
  })
  it('never hides kept (selected, dragging) or unmeasured nodes', () => {
    const hidden = cullNodes([
      { id: 'kept', box: box(5000, 5000), keep: true },
      { id: 'unmeasured', box: null },
      { id: 'zero', box: box(5000, 5000, 0, 0) },
    ], view)
    expect(hidden.size).toBe(0)
  })
  it('uses the margin so nodes just off screen stay shown', () => {
    const near = [{ id: 'near', box: box(1100, 10) }]
    expect(cullNodes(near, viewBox([0, 0, 1], 1000, 800, 0)).has('near')).toBe(true)
    expect(cullNodes(near, viewBox([0, 0, 1], 1000, 800)).has('near')).toBe(false)
  })
  it('follows zoom: zoomed out, far nodes come into view', () => {
    const far = [{ id: 'far', box: box(3000, 3000) }]
    expect(cullNodes(far, viewBox([0, 0, 1], 1000, 800, 0)).size).toBe(1)
    expect(cullNodes(far, viewBox([0, 0, 0.25], 1000, 800, 0)).size).toBe(0)
  })
})

describe('cullEdges', () => {
  const view = viewBox([0, 0, 1], 1000, 800, 0)
  const boxes = new Map([['a', box(10, 10)], ['b', box(3000, 10)], ['c', box(3000, 3000)], ['d', box(-3000, 3000)]])
  it('keeps an edge that crosses the view even when both ends are off screen', () => {
    const hidden = cullEdges([
      { id: 'ab', source: 'a', target: 'b' },
      { id: 'bc', source: 'b', target: 'c' },
      { id: 'db', source: 'd', target: 'b' },
      { id: 'ax', source: 'a', target: 'missing' },
    ], boxes, view)
    expect([...hidden]).toEqual(['bc'])
  })
})

describe('flips', () => {
  it('lists only the ids whose state changed', () => {
    expect(flips(new Set(['a', 'b']), new Set(['b', 'c']))).toEqual({ hide: ['c'], show: ['a'] })
    expect(flips(new Set(['a']), new Set(['a']))).toEqual({ hide: [], show: [] })
  })
})

describe('overlaps', () => {
  it('treats touching edges as apart', () => {
    expect(overlaps(box(0, 0), box(100, 0))).toBe(false)
    expect(overlaps(box(0, 0), box(99, 99))).toBe(true)
  })
})

describe('placeholderLod', () => {
  it('swaps node bodies for flat boxes only far out on a big canvas, with hysteresis', () => {
    expect(placeholderLod(0.15, 1000, false)).toBe(true)
    expect(placeholderLod(0.22, 1000, false)).toBe(false)
    expect(placeholderLod(0.22, 1000, true)).toBe(true)
    expect(placeholderLod(0.3, 1000, true)).toBe(false)
    expect(placeholderLod(0.1, 20, false)).toBe(false)
  })
})
