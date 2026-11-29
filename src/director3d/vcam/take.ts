import * as THREE from 'three'

import { NO_TARGET, rotationOf } from '../cameraPose'
import { MAX_DURATION, newCamera, newId, type CameraKey, type Composition } from '../model'
import { newCameraTrack } from '../timeline'
import type { RigPose } from './rig'

const KEY_STEP_MS = 1000 / 15
const SAMPLE_MS = 1000 / 30

interface Sample { ms: number; pose: RigPose }

export class Take {
  private samples: Sample[] = []
  private started = performance.now()
  private last = -Infinity

  constructor(readonly at: number) {}

  push(pose: RigPose, force = false) {
    const now = performance.now()
    if (!force && now - this.last < SAMPLE_MS) return
    this.last = now
    this.samples.push({ ms: now - this.started, pose })
  }

  keys(): CameraKey[] {
    const kept = this.samples.filter((s, i) => i === 0 || i === this.samples.length - 1 || Math.floor(s.ms / KEY_STEP_MS) !== Math.floor(this.samples[i - 1].ms / KEY_STEP_MS))
    const r = (n: number) => Math.round(n * 1000) / 1000
    return kept.map(({ ms, pose }) => ({ time: r(this.at + ms / 1000), position: pose.position, quaternion: pose.quaternion, fov: r(pose.fov) }))
  }
}

export function importTake(c: Composition, take: Take, label: string): Composition | null {
  const keys = take.keys().filter((k) => k.time <= MAX_DURATION)
  if (keys.length < 2 || keys[keys.length - 1].time - keys[0].time < 1 / 30) return null
  const first = keys[0]
  const rotation = new THREE.Quaternion(...first.quaternion!)
  const ahead = new THREE.Vector3(0, 0, -10).applyQuaternion(rotation)
  const camera = newCamera(label, {
    position: first.position!, lookAtTarget: NO_TARGET, cameraQuaternion: first.quaternion, cameraRotation: rotationOf(rotation), fov: first.fov!,
    lookAt: { x: first.position!.x + ahead.x, y: first.position!.y + ahead.y, z: first.position!.z + ahead.z },
  })
  const track = { ...newCameraTrack(camera.id, label, newId()), keyframes: keys }
  const end = keys[keys.length - 1].time
  return {
    ...c,
    cameras: [...c.cameras, camera],
    animation: {
      ...c.animation,
      cameraTracks: [...c.animation.cameraTracks, track],
      activeCameraTrackId: track.id,
      duration: Math.max(c.animation.duration, Math.min(MAX_DURATION, Math.ceil(end * 10) / 10)),
    },
  }
}
