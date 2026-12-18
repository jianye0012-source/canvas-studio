import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { MAIN_CAMERA_ID, newComposition } from './model'
import { attachPath } from './pathBind'
import { drawTracks } from './pathMeshes'
import { setKey, trackFor } from './trackEdit'

const lines = (g: THREE.Group) => g.children.filter((o): o is THREE.Line => o instanceof THREE.Line)
const tubes = (g: THREE.Group) => g.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh && o.geometry instanceof THREE.TubeGeometry)

describe('drawTracks', () => {
  it('draws a keyed camera move as a tube along the path, and only thin lines from each key to the point it looks at', () => {
    let c = newComposition('Main')
    c = setKey(c, MAIN_CAMERA_ID, ['position', 'lookAt'], 0, 'Camera', { position: { x: -2, y: 2, z: 10 }, lookAt: { x: 0, y: 1, z: 0 } })
    c = setKey(c, MAIN_CAMERA_ID, ['position', 'lookAt'], 2, 'Camera', { position: { x: 3, y: 3, z: 10 }, lookAt: { x: 1, y: 1, z: 0 } })
    const g = new THREE.Group()
    expect(drawTracks(g, c, [trackFor(c.animation, MAIN_CAMERA_ID)!], null)).toHaveLength(1)
    expect(lines(g)).toHaveLength(3)
    const [tube] = tubes(g)
    expect(tubes(g)).toHaveLength(1)
    tube.geometry.computeBoundingBox()
    const box = tube.geometry.boundingBox!
    expect([box.min.x, box.max.x, box.min.z, box.max.z]).toEqual([-2, 3, 10, 10].map((v) => expect.closeTo(v, 1)))
    expect(box.min.y).toBeGreaterThan(1.9)
    expect((tube.material as THREE.MeshBasicMaterial).opacity).toBe(0.42)
  })

  it('lays a tube under a drawn path and makes it stronger while the path is picked', () => {
    const c = newComposition('Main')
    const id = MAIN_CAMERA_ID
    const pathed = attachPath(c, id, 'line', undefined, 'Camera', 'Line')
    const ref = trackFor(pathed.animation, id)!
    const pathId = ref.track.motionPathId!
    const g = new THREE.Group()
    drawTracks(g, pathed, [ref], null)
    expect(tubes(g).map((m) => (m.material as THREE.MeshBasicMaterial).opacity)).toEqual([0.42])
    drawTracks(g, pathed, [ref], { kind: 'path', pathId, editing: false })
    expect(tubes(g).map((m) => (m.material as THREE.MeshBasicMaterial).opacity)).toEqual([0.56])
    expect(lines(g).find((l) => l.userData.pathId === pathId)).toBeDefined()
  })
})
