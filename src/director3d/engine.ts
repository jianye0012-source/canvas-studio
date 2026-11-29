import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

import { canvasBlob } from '../platform/media'
import { PanoramaSky } from '../three/panoramaSky'
import { createRenderer } from '../three/renderer'
import { SpaceController } from '../three/space'
import { SplatSpace } from '../three/splat'
import { Gizmo, type TransformChange, type TransformMode } from './gizmo'
import { SceneLights } from './lighting'
import { HELPER_LAYER } from './markers'
import { DEFAULT_SKY, type Composition, type JointAngles, type Vec3 } from './model'

/** The director's own view starts above, behind and to the side of the main camera, so the camera and the cone it sees show in the scene. */
const EDITOR_VIEW_POSITION: Vec3 = { x: 4.5, y: 3.8, z: 14 }
const EDITOR_VIEW_LOOK_AT: Vec3 = { x: 0, y: 1.1, z: 3.5 }
import { SceneSync } from './sync'

export { HELPER_LAYER } from './markers'
export type { TransformChange, TransformMode } from './gizmo'

export type ViewMode = { kind: 'director' } | { kind: 'camera'; id: string }
export type Sampler = (c: Composition, time: number) => Composition
export type PresetView = 'top' | 'front' | 'reset'
export interface DrivenPose { position: Vec3; quaternion: [number, number, number, number]; fov: number }

export interface EngineEvents {
  pick: (id: string | null, additive: boolean) => void
  transform: (changes: TransformChange[], transient: boolean) => void
  cameraMove: (id: string, pose: { position: Vec3; lookAt: Vec3 }) => void
  view: () => void
}

export function shotSize(aspect: number | null): { width: number; height: number } {
  const ar = aspect ?? 16 / 9
  const width = Math.round(1280 * Math.min(ar, 2))
  return { width, height: Math.round(width / ar) }
}

const FLY_KEYS = new Set(['w', 'a', 's', 'd', 'q', 'e'])
const SNAP_STEP = 0.25
const r3 = (n: number) => Math.round(n * 1000) / 1000
const plain = (v: THREE.Vector3): Vec3 => ({ x: r3(v.x), y: r3(v.y), z: r3(v.z) })

export class DirectorEngine {
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly root = new THREE.Group()
  readonly editorCamera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000)
  readonly controls: OrbitControls
  readonly sync: SceneSync
  readonly gizmo: Gizmo
  readonly keys = new Set<string>()
  readonly frameHooks = new Set<(dt: number) => void>()
  private driven: DrivenPose | null = null
  fast = false
  sampler: Sampler | null = null
  private time = 0
  private composition: Composition | null = null
  private events: Partial<EngineEvents>
  private host: HTMLElement
  private shots: THREE.WebGLRenderer | null = null
  private frame = 0
  private timer = new THREE.Timer()
  private sky: PanoramaSky
  private lights: SceneLights
  private skyHolder = new THREE.Group()
  private ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  private grid: THREE.GridHelper
  private space: THREE.Object3D | null = null
  private spaceView = new SpaceController(this)
  readonly splat: SplatSpace
  private view: ViewMode = { kind: 'director' }
  private directorPose: { position: THREE.Vector3; target: THREE.Vector3 } | null = null
  private aspect: number | null = null
  private selection: string[] = []
  private down: { x: number; y: number } | null = null
  private snap = false
  private orbiting = false

  constructor(host: HTMLElement, events: Partial<EngineEvents> = {}) {
    this.host = host
    this.events = events
    this.renderer = createRenderer({ preserveDrawingBuffer: true })
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    host.appendChild(this.renderer.domElement)
    this.scene.background = new THREE.Color(DEFAULT_SKY)
    this.root.name = 'SceneContentRoot'
    this.scene.add(this.root, this.skyHolder)
    this.sky = new PanoramaSky(this.skyHolder, () => this.events.view?.())
    this.lights = new SceneLights(this.scene)
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#0d1829', roughness: 0.9, transparent: true, opacity: 0.4, depthWrite: false }))
    this.ground.rotation.x = -Math.PI / 2
    this.ground.receiveShadow = true
    this.ground.name = 'Ground'
    this.grid = new THREE.GridHelper(20, 20, '#3b7a9e', '#1e4d6a')
    ;(this.grid.material as THREE.Material).transparent = true
    ;(this.grid.material as THREE.Material).opacity = 0.8
    this.root.add(this.ground, this.grid)
    this.editorCamera.layers.enable(HELPER_LAYER)
    this.controls = new OrbitControls(this.editorCamera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.08
    this.controls.addEventListener('change', () => this.events.view?.())
    this.controls.addEventListener('end', () => this.cameraMoved())
    this.sync = new SceneSync(this.root, () => this.events.view?.())
    this.splat = new SplatSpace(this.scene, this.root, () => this.events.view?.())
    this.gizmo = new Gizmo(
      this.editorCamera,
      this.renderer.domElement,
      this.root,
      (changes, transient) => this.events.transform?.(this.grounded(changes), transient),
      (on) => { this.controls.enabled = !on },
    )
    this.scene.add(this.gizmo.helper)
    this.resetView()
    const canvas = this.renderer.domElement
    canvas.addEventListener('pointerdown', this.onDown)
    canvas.addEventListener('pointerup', this.onUp)
    this.loop()
  }

  private get scale() {
    return this.composition?.environment.sceneScale ?? 3
  }

  private toWorld(v: Vec3) {
    return this.root.localToWorld(new THREE.Vector3(v.x, v.y, v.z))
  }

  private toLocal(v: THREE.Vector3): Vec3 {
    return plain(this.root.worldToLocal(v.clone()))
  }

  applyComposition(c: Composition) {
    const first = !this.composition
    this.composition = c
    const env = c.environment
    this.root.scale.setScalar(env.sceneScale)
    this.root.position.set(env.sceneTranslation.x, env.sceneTranslation.y, env.sceneTranslation.z)
    this.root.rotation.set(...([env.sceneRotation.x, env.sceneRotation.y, env.sceneRotation.z].map((d) => THREE.MathUtils.degToRad(d)) as [number, number, number]))
    this.root.updateMatrixWorld(true)
    ;(this.scene.background as THREE.Color).set(env.skyColor || DEFAULT_SKY)
    this.lights.apply(env.lighting)
    this.ground.visible = this.grid.visible = env.groundVisible
    this.ground.material.opacity = env.groundOpacity
    this.ground.position.y = this.grid.position.y = env.groundHeight
    this.sky.set(env.panoramaUrl, env.panoramaRotationY, env.panoramaRadius)
    const space = env.space
    void this.spaceView.sync(space?.kind === 'mesh' ? space : undefined)
    if (space?.kind === 'splat') {
      void this.splat.attach(this.renderer)
      void this.splat.load(space.url, space.name, space.shDegree)
      this.splat.setTransform(space.position, space.rotation, space.scale)
    } else this.splat.unload()
    this.sync.aspect = this.frameAspect()
    this.sync.apply(this.sampler ? this.sampler(c, this.time) : c)
    this.gizmo.setSnap(!!this.snap, SNAP_STEP * this.scale)
    if (first) this.resetView()
    this.attachGizmo()
    if (this.view.kind === 'camera' && !this.gizmo.dragging && !this.orbiting) this.lookThrough(this.view.id)
  }

  setSnap(on: boolean) {
    this.snap = on
    this.gizmo.setSnap(on, SNAP_STEP * this.scale)
  }

  setLabels(on: boolean) {
    this.sync.setLabels(on)
  }

  setPose(id: string, angles: JointAngles) {
    this.sync.setPose(id, angles)
  }

  showJoints(id: string | null) {
    this.sync.showJoints(id)
  }

  setSelection(ids: string[]) {
    this.selection = ids
    this.sync.setSelected(ids)
    this.attachGizmo()
  }

  private attachGizmo() {
    const c = this.composition
    const locked = (id: string) => !!c && [...c.characters, ...c.props, ...c.cameras, ...c.emptyObjects].some((e) => e.id === id && e.locked)
    const ids = this.selection.filter((id) => !locked(id) && !(this.view.kind === 'camera' && this.view.id === id))
    this.gizmo.attach(ids.map((id) => ({ id, object: this.sync.objectOf(id)! })).filter((o) => o.object))
  }

  setTransformMode(mode: TransformMode) {
    this.gizmo.setMode(mode)
  }

  setView(mode: ViewMode) {
    if (mode.kind === this.view.kind && (mode.kind === 'director' || mode.id === (this.view as { id: string }).id)) return
    if (this.view.kind === 'director' && mode.kind === 'camera') this.directorPose = { position: this.editorCamera.position.clone(), target: this.controls.target.clone() }
    this.view = mode
    this.controls.enableDamping = mode.kind === 'director'
    if (mode.kind === 'camera') this.lookThrough(mode.id)
    else if (this.directorPose) {
      this.editorCamera.position.copy(this.directorPose.position)
      this.controls.target.copy(this.directorPose.target)
      this.editorCamera.fov = 50
      this.editorCamera.updateProjectionMatrix()
    }
    this.editorCamera.layers[mode.kind === 'camera' ? 'disable' : 'enable'](HELPER_LAYER)
    this.attachGizmo()
  }

  private lookThrough(id: string) {
    const entry = this.sync.cameras.get(id)
    const cam = this.composition?.cameras.find((e) => e.id === id)
    if (!entry || !cam) return
    entry.group.updateMatrixWorld(true)
    const position = entry.group.getWorldPosition(new THREE.Vector3())
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(entry.group.getWorldQuaternion(new THREE.Quaternion()))
    const distance = Math.max(position.distanceTo(this.toWorld(cam.lookAt)), 1)
    this.editorCamera.position.copy(position)
    this.controls.target.copy(position.clone().add(forward.multiplyScalar(distance)))
    this.editorCamera.fov = cam.fov
    this.editorCamera.updateProjectionMatrix()
    this.controls.update()
  }

  private cameraMoved() {
    this.orbiting = false
    if (this.view.kind !== 'camera') return
    this.events.cameraMove?.(this.view.id, { position: this.toLocal(this.editorCamera.position), lookAt: this.toLocal(this.controls.target) })
  }

  setAspect(ratio: number | null) {
    if (ratio === this.aspect) return
    this.aspect = ratio
    this.sync.aspect = this.frameAspect()
    if (this.composition) this.sync.apply(this.composition)
  }

  private frameAspect() {
    return this.aspect ?? this.host.clientWidth / Math.max(this.host.clientHeight, 1)
  }

  private resetView() {
    const s = this.scale
    this.editorCamera.position.copy(this.toWorld(EDITOR_VIEW_POSITION))
    this.controls.target.copy(this.toWorld(EDITOR_VIEW_LOOK_AT))
    this.controls.minDistance = 1
    this.controls.maxDistance = 60 * Math.max(s / 3, 1)
    this.controls.update()
  }

  presetView(view: PresetView) {
    if (view === 'reset') return this.resetView()
    const target = this.controls.target.clone()
    const d = Math.max(this.editorCamera.position.distanceTo(target), 6)
    this.editorCamera.position.copy(target).add(view === 'top' ? new THREE.Vector3(0, d, 0.001) : new THREE.Vector3(0, 0, d))
    this.controls.update()
  }

  viewCamera(): { position: Vec3; lookAt: Vec3; fov: number } {
    return { position: this.toLocal(this.editorCamera.position), lookAt: this.toLocal(this.controls.target), fov: Math.round(this.editorCamera.fov * 10) / 10 }
  }

  sampleAt(time: number) {
    this.time = time
    if (this.composition) this.applyComposition(this.composition)
  }

  private shotCamera(cameraId: string, width: number, height: number): THREE.PerspectiveCamera {
    this.shots ??= createRenderer({ preserveDrawingBuffer: true })
    this.shots.shadowMap.enabled = true
    this.shots.setPixelRatio(1)
    this.shots.setSize(width, height, false)
    const source = this.sync.cameras.get(cameraId)?.camera ?? this.editorCamera
    const camera = source.clone()
    source.getWorldPosition(camera.position)
    source.getWorldQuaternion(camera.quaternion)
    camera.aspect = width / height
    camera.layers.set(0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld(true)
    return camera
  }

  async prepareShot(cameraId: string, width: number, height: number) {
    if (!this.splat.active) return
    const camera = this.shotCamera(cameraId, width, height)
    await this.splat.settle(this.shots!, camera)
  }

  renderCamera(cameraId: string, width: number, height: number): HTMLCanvasElement {
    const camera = this.shotCamera(cameraId, width, height)
    const shots = this.shots!
    const labels = this.sync.labels
    const gizmo = this.gizmo.helper.visible
    this.sync.setLabels(false)
    this.gizmo.helper.visible = false
    this.splat.use(shots)
    shots.render(this.scene, camera)
    this.splat.use(this.renderer)
    this.gizmo.helper.visible = gizmo
    this.sync.setLabels(labels)
    return shots.domElement
  }

  async renderImage(cameraId: string, width: number, height: number, type = 'image/jpeg', quality = 0.92): Promise<Blob> {
    await this.prepareShot(cameraId, width, height)
    const canvas = this.renderCamera(cameraId, width, height)
    return canvasBlob(canvas, type, quality)
  }

  captureFrame(time: number, cameraId: string, width: number, height: number): HTMLCanvasElement {
    this.sampleAt(time)
    return this.renderCamera(cameraId, width, height)
  }

  objectOf(id: string): THREE.Object3D | null {
    return this.sync.characters.get(id)?.rig?.model ?? null
  }

  async whenLoaded(): Promise<void> {
    await Promise.all(this.sync.loading)
  }

  setPanorama(url: string, rotationY: number, radius: number) {
    this.sky.set(url, rotationY, radius)
  }

  setSpace(object: THREE.Object3D | null) {
    this.space?.removeFromParent()
    this.space = object
    if (object) this.root.add(object)
    this.skyHolder.visible = !object
  }

  private grounded(changes: TransformChange[]): TransformChange[] {
    const c = this.composition
    if (!c?.environment.space?.groundSnap) return changes
    return changes.map((ch) => {
      const p = ch.position
      if (!p || !c.characters.some((e) => e.id === ch.id)) return ch
      return { ...ch, position: { ...p, y: this.groundAt(p.x, p.z, p.y) ?? p.y } }
    })
  }

  groundAt(x: number, z: number, y = 0): number | null {
    return this.splat.active ? this.splat.groundAt(x, z) : this.spaceView.groundAt(x, z, y)
  }

  groundPoint(clientX: number, clientY: number): Vec3 | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), this.editorCamera)
    const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(this.ground.matrixWorld)
    const hit = ray.ray.intersectPlane(plane, new THREE.Vector3())
    if (!hit) return null
    const p = this.toLocal(hit)
    const y = this.composition?.environment.space?.groundSnap ? this.groundAt(p.x, p.z, p.y) : null
    return y === null ? p : { ...p, y: r3(y) }
  }

  centerPoint(): Vec3 {
    const rect = this.renderer.domElement.getBoundingClientRect()
    return this.groundPoint(rect.left + rect.width / 2, rect.top + rect.height / 2) ?? { x: 0, y: 0, z: 0 }
  }

  private pick(clientX: number, clientY: number): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ray = new THREE.Raycaster()
    ray.near = 0.5
    ray.layers.enable(HELPER_LAYER)
    ray.setFromCamera(new THREE.Vector2(((clientX - rect.left) / rect.width) * 2 - 1, -((clientY - rect.top) / rect.height) * 2 + 1), this.editorCamera)
    const hits = ray.intersectObjects(this.root.children.filter((o) => o.userData.entityId && o.visible), true)
    for (const hit of hits) {
      if (hit.object instanceof THREE.Sprite || !hit.object.visible) continue
      let o: THREE.Object3D | null = hit.object
      while (o && !o.userData.entityId) o = o.parent
      if (o) return o.userData.entityId
    }
    return null
  }

  private onDown = (e: PointerEvent) => {
    this.down = { x: e.clientX, y: e.clientY }
    this.orbiting = this.view.kind === 'camera'
  }

  private onUp = (e: PointerEvent) => {
    const d = this.down
    this.down = null
    if (!d || this.gizmo.dragging || e.button !== 0 || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 4) return
    this.events.pick?.(this.pick(e.clientX, e.clientY), e.shiftKey || e.ctrlKey || e.metaKey)
  }

  private fly(dt: number) {
    if (![...this.keys].some((k) => FLY_KEYS.has(k))) return
    const speed = (this.fast ? 12 : 4) * this.scale * dt
    const forward = new THREE.Vector3()
    this.editorCamera.getWorldDirection(forward)
    const right = new THREE.Vector3().crossVectors(forward, this.editorCamera.up).normalize()
    const move = new THREE.Vector3()
    if (this.keys.has('w')) move.add(forward)
    if (this.keys.has('s')) move.sub(forward)
    if (this.keys.has('d')) move.add(right)
    if (this.keys.has('a')) move.sub(right)
    if (this.keys.has('e')) move.y += 1
    if (this.keys.has('q')) move.y -= 1
    move.multiplyScalar(speed)
    this.editorCamera.position.add(move)
    this.controls.target.add(move)
    this.events.view?.()
  }

  frameRect(): { x: number; y: number; width: number; height: number } {
    const { clientWidth: w, clientHeight: h } = this.host
    if (this.view.kind === 'director' || !h) return { x: 0, y: 0, width: w, height: h }
    const ar = this.frameAspect()
    const [fw, fh] = w / h > ar ? [h * ar, h] : [w, w / ar]
    return { x: (w - fw) / 2, y: (h - fh) / 2, width: fw, height: fh }
  }

  private render() {
    const { clientWidth: w, clientHeight: h } = this.host
    const r = this.renderer
    const f = this.frameRect()
    r.setSize(w, h, false)
    r.setScissorTest(true)
    r.setScissor(0, 0, w, h)
    r.setViewport(0, 0, w, h)
    r.setClearColor('#000000')
    r.clear()
    r.setScissor(f.x, f.y, f.width, f.height)
    r.setViewport(f.x, f.y, f.width, f.height)
    this.editorCamera.aspect = f.width / Math.max(f.height, 1)
    this.editorCamera.updateProjectionMatrix()
    r.render(this.scene, this.editorCamera)
  }

  drive(pose: DrivenPose | null) {
    this.driven = pose
    this.controls.enabled = !pose
  }

  private applyDriven(pose: DrivenPose) {
    const cam = this.editorCamera
    cam.position.copy(this.toWorld(pose.position))
    cam.quaternion.copy(this.root.getWorldQuaternion(new THREE.Quaternion())).multiply(new THREE.Quaternion(...pose.quaternion))
    cam.fov = pose.fov
    cam.updateProjectionMatrix()
    this.controls.target.copy(cam.position).add(new THREE.Vector3(0, 0, -10).applyQuaternion(cam.quaternion))
  }

  private loop = () => {
    this.frame = requestAnimationFrame(this.loop)
    this.timer.update()
    const dt = Math.min(this.timer.getDelta(), 0.1)
    this.fly(dt)
    for (const hook of this.frameHooks) hook(dt)
    if (this.driven) this.applyDriven(this.driven)
    else this.controls.update()
    this.render()
  }

  dispose() {
    cancelAnimationFrame(this.frame)
    const canvas = this.renderer.domElement
    canvas.removeEventListener('pointerdown', this.onDown)
    canvas.removeEventListener('pointerup', this.onUp)
    this.gizmo.dispose()
    this.controls.dispose()
    this.sync.dispose()
    this.sky.dispose()
    this.spaceView.dispose()
    this.splat.dispose()
    this.renderer.dispose()
    this.shots?.dispose()
    canvas.remove()
  }
}
