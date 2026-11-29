import * as THREE from 'three'

import type { Camera, Composition, Vec3 } from './model'
import { targetPoint } from './revision'

const D2R = THREE.MathUtils.DEG2RAD
const R2D = THREE.MathUtils.RAD2DEG

export const NO_TARGET = '__none__'

export interface CameraPose { position: THREE.Vector3; quaternion: THREE.Quaternion; lookAt: THREE.Vector3 | null }

const v3 = (v: Vec3) => new THREE.Vector3(v.x, v.y, v.z)

function followPosition(c: Composition, cam: Camera): { position: THREE.Vector3; facing?: number } | null {
  if (!cam.followTargetId) return null
  const ch = c.characters.find((e) => e.id === cam.followTargetId)
  const anchor = ch?.position ?? c.emptyObjects.find((e) => e.id === cam.followTargetId)?.position ?? targetPoint(c, cam.followTargetId)
  if (!anchor) return null
  if (cam.followViewMode === 'firstPerson' && ch) return { position: v3(anchor).add(new THREE.Vector3(0, 1.6 * ch.scale.y * ch.uniformScale, 0)), facing: ch.rotation.y }
  return { position: v3(anchor).add(v3(cam.followOffset ?? { x: 0, y: 1.5, z: 4 })) }
}

export function cameraPose(c: Composition, cam: Camera): CameraPose {
  const follow = followPosition(c, cam)
  const position = follow?.position ?? v3(cam.position)
  const o = new THREE.Object3D()
  o.position.copy(position)
  if (follow?.facing !== undefined && cam.lookAtTarget === NO_TARGET) {
    o.rotation.set(0, follow.facing * D2R + Math.PI, 0, 'YXZ')
    return { position, quaternion: o.quaternion.clone(), lookAt: null }
  }
  if (cam.lookAtTarget === NO_TARGET) {
    if (cam.cameraQuaternion) o.quaternion.fromArray(cam.cameraQuaternion)
    else o.rotation.set(cam.cameraRotation.x * D2R, cam.cameraRotation.y * D2R, cam.cameraRotation.z * D2R, 'YXZ')
    return { position, quaternion: o.quaternion.clone(), lookAt: null }
  }
  const target = (cam.lookAtTarget && targetPoint(c, cam.lookAtTarget)) || cam.lookAt
  const lookAt = v3(target)
  const cameraObject = new THREE.PerspectiveCamera()
  cameraObject.position.copy(position)
  cameraObject.lookAt(lookAt)
  return { position, quaternion: cameraObject.quaternion.clone(), lookAt }
}

export function rotationOf(q: THREE.Quaternion): Vec3 {
  const e = new THREE.Euler().setFromQuaternion(q, 'YXZ')
  const r = (n: number) => Math.round(n * R2D * 100) / 100
  return { x: r(e.x), y: r(e.y), z: r(e.z) }
}
