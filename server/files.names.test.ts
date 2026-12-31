import assert from 'node:assert/strict'
import { test } from 'node:test'

import { safeFileName } from './files'

test('upload names are accepted by Windows as well as Linux', () => {
  // Windows refuses these device names, whatever the extension
  for (const bad of ['CON', 'con', 'con.png', 'NUL', 'nul.txt', 'COM1', 'com9.png', 'LPT1', 'aux.md', 'PRN']) {
    const name = safeFileName(bad, () => 'fallback.png')
    assert.ok(name.startsWith('_'), `${bad} -> ${name}`)
  }
  // Windows silently drops a trailing dot or space, so the stored name must not have one
  assert.equal(safeFileName('shot.png. ', () => 'x'), 'shot.png')
  assert.equal(safeFileName('  notes.md  ', () => 'x'), 'notes.md')
  // a path cannot select a folder
  assert.equal(safeFileName('../../etc/passwd', () => 'x'), 'passwd')
  const windowsPath = safeFileName('..\\..\\evil.png', () => 'x')
  assert.ok(!windowsPath.includes('/') && !windowsPath.includes('\\') && windowsPath.endsWith('evil.png'), windowsPath)
  // nothing usable left: the caller's fallback decides
  assert.equal(safeFileName('', () => 'upload_1.png'), 'upload_1.png')
  assert.equal(safeFileName('...', () => 'upload_2.png'), 'upload_2.png')
  // ordinary names are kept, Chinese included
  assert.equal(safeFileName('分镜 1.png', () => 'x'), '分镜 1.png')
})
