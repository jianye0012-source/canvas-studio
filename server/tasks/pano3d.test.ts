import assert from 'node:assert/strict'
import { test } from 'node:test'

import { asDisparity, panoMesh, toDistance, writeGlb, type DepthMap } from './pano3d'

/** A synthetic panorama depth: a flat floor one unit below the camera and walls 3 units away, as inverse depth. */
function room(w = 128, h = 64): DepthMap {
  const data = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const below = Math.sin(Math.PI * ((y + 0.5) / h) - Math.PI / 2)
    const r = below > 1 / 3 ? 1 / below : 3
    for (let x = 0; x < w; x++) data[y * w + x] = 2 * (1 / r) + 0.5
  }
  return { data, width: w, height: h }
}

test('fits scale and shift on the floor band and recovers distances', () => {
  const r = toDistance(room())
  const w = 128
  const at = (y: number) => r[y * w + 10]
  assert.ok(Math.abs(at(32) - 3) < 0.05, `wall at the horizon ${at(32)}`)
  const y = 50
  const below = Math.sin(Math.PI * ((y + 0.5) / 64) - Math.PI / 2)
  assert.ok(Math.abs(at(y) - 1 / below) < 0.05, `floor ${at(y)} vs ${1 / below}`)
})

test('reads depth pictures either way round', () => {
  const near = room()
  const far = { ...near, data: near.data.map((v) => 3 - v) }
  assert.equal(asDisparity(near), near)
  const flipped = asDisparity(far)
  assert.ok(flipped.data[60 * 128] > flipped.data[32 * 128], 'the floor below should come out nearer than the horizon')
})

test('writes a valid binary glTF with the mesh and texture', () => {
  const m = room()
  const mesh = panoMesh(toDistance(m), m.width, m.height)
  assert.equal(mesh.positions.length / 3, 513 * 257)
  assert.equal(mesh.indices.length, 512 * 256 * 6)
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xd9])
  const glb = writeGlb(mesh, jpeg)
  assert.equal(glb.readUInt32LE(0), 0x46546c67)
  assert.equal(glb.readUInt32LE(8), glb.length)
  const jsonLen = glb.readUInt32LE(12)
  const gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString())
  assert.equal(gltf.accessors[0].count, 513 * 257)
  assert.equal(gltf.images[0].mimeType, 'image/jpeg')
  const binLen = glb.readUInt32LE(20 + jsonLen)
  assert.equal(binLen, gltf.buffers[0].byteLength)
  assert.equal(binLen % 4, 0)
})
