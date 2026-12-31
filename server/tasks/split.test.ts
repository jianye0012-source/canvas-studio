import assert from 'node:assert/strict'
import { test } from 'node:test'

import { splitCells } from './split'

test('splits a picture into cells, ignoring silly input', () => {
  assert.deepEqual(splitCells(1000, 800, 2, 4), { rows: 2, cols: 4, width: 250, height: 400 })
  assert.deepEqual(splitCells(1000, 800, undefined, undefined), { rows: 2, cols: 2, width: 500, height: 400 })
  assert.deepEqual(splitCells(1000, 800, 0, -3), { rows: 2, cols: 2, width: 500, height: 400 })
  assert.deepEqual(splitCells(1000, 800, 3, 1), { rows: 3, cols: 1, width: 1000, height: 266 })
})

test('refuses a grid that is too large or that the picture cannot fill', () => {
  assert.throws(() => splitCells(1000, 800, 11, 2), /最多 10×10/)
  assert.throws(() => splitCells(1000, 800, 10, 11), /最多 10×10/)
  assert.deepEqual(splitCells(1000, 800, 10, 10), { rows: 10, cols: 10, width: 100, height: 80 })
  assert.throws(() => splitCells(1000, 800, 12, 12), /最多 10×10/)
  assert.throws(() => splitCells(4, 4, 8, 8), /切不成 8×8/)
  assert.throws(() => splitCells(0, 0, 2, 2), /读不出图片尺寸/)
})
