import * as THREE from 'three'
import { TransformControls } from 'three/examples/jsm/controls/TransformControls.js'

import { HELPER_LAYER, onHelperLayer } from './markers'
import type { Vec3 } from './model'

export type TransformMode = 'translate' | 'rotate' | 'scale'

export interface TransformChange { id: string; position?: Vec3; rotation?: Vec3; quaternion?: [number, number, number, number]; scale?: Vec3 }

const R2D = THREE.MathUtils.RAD2DEG
const r3 = (n: number) => Math.round(n * 1000) / 1000
const vec = (v: THREE.Vector3): Vec3 => ({ x: r3(v.x), y: r3(v.y), z: r3(v.z) })
const deg = (e: THREE.Euler): Vec3 => ({ x: r3(e.x * R2D), y: r3(e.y * R2D), z: r3(e.z * R2D) })

interface Member { id: string; object: THREE.Object3D; start: THREE.Matrix4 }

export class Gizmo {
  readonly controls: TransformControls
  private pivot = new THREE.Object3D()
  private members: Member[] = []
  private pivotStart = new THREE.Matrix4()
  private mode: TransformMode = 'translate'
  dragging = false
  private moved = false

  constructor(camera: THREE.Camera, dom: HTMLElement, root: THREE.Object3D, private emit: (changes: TransformChange[], transient: boolean) => void, onDragging: (on: boolean) => void) {
    this.controls = new TransformControls(camera, dom)
    this.controls.setSize(0.8)
    onHelperLayer(this.controls.getHelper())
    this.controls.getRaycaster().layers.enable(HELPER_LAYER)
    root.add(this.pivot)
    this.controls.addEventListener('dragging-changed', (e) => {
      this.dragging = !!e.value
      onDragging(this.dragging)
      if (this.dragging) this.begin()
      else if (this.moved) this.emit(this.changes(), false)
    })
    this.controls.addEventListener('objectChange', () => {
      this.moved = true
      this.emit(this.changes(), true)
    })
  }

  get helper() {
    return this.controls.getHelper()
  }

  setCamera(camera: THREE.Camera) {
    this.controls.camera = camera
  }

  setMode(mode: TransformMode) {
    this.mode = mode
    this.controls.setMode(mode)
  }

  setSnap(on: boolean, step: number) {
    this.controls.setTranslationSnap(on ? step : null)
    this.controls.setRotationSnap(on ? THREE.MathUtils.degToRad(15) : null)
  }

  attach(objects: { id: string; object: THREE.Object3D }[]) {
    if (this.dragging) return
    this.members = objects.map((o) => ({ ...o, start: new THREE.Matrix4() }))
    if (!objects.length) return void this.controls.detach()
    if (objects.length === 1) return void this.controls.attach(objects[0].object)
    const center = new THREE.Vector3()
    for (const o of objects) center.add(o.object.position)
    this.pivot.position.copy(center.divideScalar(objects.length))
    this.pivot.rotation.set(0, 0, 0)
    this.pivot.scale.set(1, 1, 1)
    this.controls.attach(this.pivot)
  }

  private begin() {
    this.moved = false
    this.pivot.updateMatrix()
    this.pivotStart.copy(this.pivot.matrix)
    for (const m of this.members) {
      m.object.updateMatrix()
      m.start.copy(m.object.matrix)
    }
  }

  private changes(): TransformChange[] {
    if (this.members.length > 1) {
      this.pivot.updateMatrix()
      const delta = this.pivot.matrix.clone().multiply(this.pivotStart.clone().invert())
      for (const m of this.members) {
        delta.clone().multiply(m.start).decompose(m.object.position, m.object.quaternion, m.object.scale)
      }
    }
    return this.members.map(({ id, object }) => {
      if (this.mode === 'translate') return { id, position: vec(object.position) }
      if (this.mode === 'rotate') return { id, rotation: deg(object.rotation), quaternion: object.quaternion.toArray() as [number, number, number, number], position: vec(object.position) }
      return { id, scale: vec(object.scale), position: vec(object.position) }
    })
  }

  dispose() {
    this.controls.detach()
    this.controls.dispose()
    this.pivot.removeFromParent()
  }
}
