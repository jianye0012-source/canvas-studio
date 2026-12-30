import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'

import { cleanupTemp } from './files'
import { galleryRel } from './galleryFiles'
import { fileSecretBox } from './secrets'

test('temp material from old runs is cleaned up, fresh work is left alone', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'temp-clean-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const root = join(dir, 'temp')
  const sub = join(root, 'canvas-studio')
  mkdirSync(sub, { recursive: true })
  const old = join(sub, 'src_old.mp4')
  const fresh = join(sub, 'src_new.mp4')
  writeFileSync(old, 'old')
  writeFileSync(fresh, 'new')
  const longAgo = (Date.now() - 48 * 3600 * 1000) / 1000
  utimesSync(old, longAgo, longAgo)
  assert.equal(cleanupTemp(root), 1)
  assert.equal(cleanupTemp(root), 0)
})

test('a malformed gallery URL is a miss, not a crash', () => {
  assert.equal(galleryRel('/img/%E0%A4%A.png'), null)
  assert.equal(galleryRel('/img/../secret'), null)
  assert.equal(galleryRel('/img/p1.png'), 'img/p1.png')
})

test('a damaged key decrypts to empty instead of failing every request', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'secret-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const box = fileSecretBox(dir)
  const sealed = box.encrypt('sk-live-123')
  assert.equal(box.decrypt(sealed), 'sk-live-123')
  assert.equal(box.decrypt(sealed.slice(0, 12)), '')
  assert.equal(box.decrypt('v1:'), '')
  assert.equal(box.decrypt('not-a-sealed-value'), '')
  writeFileSync(join(dir, '.secret-key'), Buffer.from('short').toString('base64'))
  assert.throws(() => fileSecretBox(dir), /密钥文件损坏/)
})
