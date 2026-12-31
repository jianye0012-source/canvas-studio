import assert from 'node:assert/strict'
import { test } from 'node:test'

import { filterScript, INLINE_FILTER_MAX } from './timeline'

test('a short filter graph stays on the command line, a long one goes to a script file', () => {
  assert.equal(filterScript('[0:v]null[vout]'), null)
  assert.equal(filterScript('x'.repeat(INLINE_FILTER_MAX)), null)
  const long = 'x'.repeat(INLINE_FILTER_MAX + 1)
  assert.equal(filterScript(long), long)
})
