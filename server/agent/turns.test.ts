import assert from 'node:assert/strict'
import { test } from 'node:test'

import { resumesQueue } from './turns'

test('a stopped turn holds the queue, unless the stop was "send now"', () => {
  // the user pressed stop: queued messages wait for an explicit send
  assert.equal(resumesQueue('stopped', 2, false), false)
  assert.equal(resumesQueue('stopped', 0, false), true)
  // "send now" aborted the turn on the user's behalf: that message must start at once
  assert.equal(resumesQueue('stopped', 2, true), true)
  // a turn that finished on its own always lets the next queued message start
  assert.equal(resumesQueue('done', 2, false), true)
  assert.equal(resumesQueue('error', 1, false), true)
})
