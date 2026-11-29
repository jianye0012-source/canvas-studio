import * as THREE from 'three'

import { t } from '../platform/i18n'
import { nodeById } from '../canvas/store'
import { sendShotToCanvas, uploadShot } from './canvas'
import { NO_TARGET, rotationOf } from './cameraPose'
import type { TransformChange } from './engine'
import { shotSize } from './engine'
import { findEntity, MAIN_CAMERA_ID, newId, vec, type BodyType, type Camera, type Character, type Composition, type EntityRef, type Prop, type PropAssetId, type Screenshot, type Vec3 } from './model'
import { addCamera, addCharacter, addCrowd, addEmptyObject, addProp, besideOthers, clearOfAll, facingYaw, groupEntities, removeEntities, ungroup, updateEntity } from './ops'
import { scene, selectedRefs, useDirector } from './store'

export const commit = (next: Composition, transient = false) => useDirector.getState().commit(next, transient)

export function patchEntity<T extends object>(ref: EntityRef, patch: Partial<T>, transient = false) {
  commit(updateEntity<T>(scene(), ref, patch), transient)
}

export function patchSelected<T extends object>(kind: EntityRef['kind'], patch: (e: T) => Partial<T>, transient = false) {
  let c = scene()
  for (const ref of selectedRefs().filter((r) => r.kind === kind)) {
    const list = { character: c.characters, prop: c.props, camera: c.cameras, emptyObject: c.emptyObjects, group: c.characterGroups }[kind] as unknown as (T & { id: string })[]
    const e = list.find((x) => x.id === ref.id)
    if (e) c = updateEntity<T>(c, ref, patch(e))
  }
  commit(c, transient)
}

function spot(): { at: Vec3; yaw: number } {
  const engine = useDirector.getState().engine
  const at = engine?.centerPoint() ?? vec()
  const eye = engine?.viewCamera().position ?? { x: 0, y: 0, z: 10 }
  return { at: { x: at.x, y: 0, z: at.z }, yaw: facingYaw(at, eye) }
}

export const spotAt = () => spot().at

const selectAfter =([c, id]: [Composition, string]) => {
  commit(c)
  useDirector.getState().select([id])
}

export function addCharacterHere(body: BodyType, patch?: Partial<Character>) {
  const { at, yaw } = spot()
  selectAfter(addCharacter(scene(), body, besideOthers(scene(), at), yaw, patch))
}

export function addCrowdHere(rows: number, cols: number, spacing: number) {
  const { at, yaw } = spot()
  selectAfter(addCrowd(scene(), rows, cols, spacing, at, yaw))
}

export function addPropHere(assetId: PropAssetId, patch?: Partial<Prop>) {
  const at = patch?.position ?? clearOfAll(scene(), spot().at)
  selectAfter(addProp(scene(), assetId, at, patch))
}

export function addEmptyHere() {
  selectAfter(addEmptyObject(scene(), clearOfAll(scene(), spot().at)))
}

export function addCameraFrom(patch: Partial<Camera>) {
  selectAfter(addCamera(scene(), patch))
}

export function cameraFromView(): Partial<Camera> {
  const view = useDirector.getState().engine!.viewCamera()
  return { position: view.position, lookAt: view.lookAt, fov: view.fov }
}

export function viewToCamera(id: string) {
  const { position, lookAt, fov } = useDirector.getState().engine!.viewCamera()
  patchEntity<Camera>({ kind: 'camera', id }, { position, lookAt, fov, lookAtTarget: '', cameraQuaternion: undefined, followTargetId: undefined })
  useDirector.getState().notify(t('d3.viewApplied'))
}

export function applyTransform(changes: TransformChange[], transient: boolean) {
  let c = scene()
  for (const ch of changes) {
    const ref = findEntity(c, ch.id)
    if (!ref) continue
    if (ref.kind === 'character' || ref.kind === 'prop') {
      const e = (ref.kind === 'character' ? c.characters : c.props).find((x) => x.id === ch.id)!
      const scale = ch.scale && { x: ch.scale.x / e.uniformScale, y: ch.scale.y / e.uniformScale, z: ch.scale.z / e.uniformScale }
      c = updateEntity<Character | Prop>(c, ref, { position: ch.position ?? e.position, rotation: ch.rotation ?? e.rotation, scale: scale ?? e.scale })
    } else if (ref.kind === 'emptyObject') {
      c = updateEntity(c, ref, { position: ch.position })
    } else if (ref.kind === 'camera') {
      const cam = c.cameras.find((x) => x.id === ch.id)!
      const delta = ch.position ? { x: ch.position.x - cam.position.x, y: ch.position.y - cam.position.y, z: ch.position.z - cam.position.z } : vec()
      const rotated = ch.quaternion && { lookAtTarget: NO_TARGET, cameraQuaternion: ch.quaternion, cameraRotation: rotationOf(new THREE.Quaternion(...ch.quaternion)) }
      const lookAt = cam.lookAtTarget ? cam.lookAt : { x: cam.lookAt.x + delta.x, y: cam.lookAt.y + delta.y, z: cam.lookAt.z + delta.z }
      c = updateEntity<Camera>(c, ref, { position: ch.position ?? cam.position, lookAt, ...rotated })
    }
  }
  commit(c, transient)
}

export function moveCamera(id: string, pose: { position: Vec3; lookAt: Vec3 }) {
  patchEntity<Camera>({ kind: 'camera', id }, { position: pose.position, lookAt: pose.lookAt, lookAtTarget: '', cameraQuaternion: undefined, followTargetId: undefined })
}

export function deleteSelection() {
  const { selected, select } = useDirector.getState()
  const ids = selected.filter((id) => id !== MAIN_CAMERA_ID)
  if (!ids.length) return
  commit(removeEntities(scene(), ids))
  select([])
}

export function groupSelection() {
  const done = groupEntities(scene(), selectedRefs())
  if (done) selectAfter(done)
}

export function ungroupSelection() {
  const ids = selectedRefs().filter((r) => r.kind === 'group').map((r) => r.id)
  if (ids.length) commit(ungroup(scene(), ids))
}

let clipboard: { characters: Character[]; props: Prop[]; cameras: Camera[] } | null = null

export function copySelection() {
  const c = scene()
  const ids = new Set(useDirector.getState().selected)
  clipboard = { characters: c.characters.filter((e) => ids.has(e.id)), props: c.props.filter((e) => ids.has(e.id)), cameras: c.cameras.filter((e) => ids.has(e.id)) }
  if (clipboard.characters.length + clipboard.props.length + clipboard.cameras.length) useDirector.getState().notify(t('d3.copied'))
}

export function paste(at: Vec3 | null) {
  if (!clipboard) return
  const items = [...clipboard.characters, ...clipboard.props]
  const center = items.length ? items.reduce((s, e) => ({ x: s.x + e.position.x / items.length, y: 0, z: s.z + e.position.z / items.length }), vec()) : vec()
  const shift = (p: Vec3) => (at ? { x: p.x - center.x + at.x, y: p.y, z: p.z - center.z + at.z } : { x: p.x + 0.5, y: p.y, z: p.z + 0.5 })
  let c = scene()
  const ids: string[] = []
  const take = ([next, id]: [Composition, string]) => {
    c = next
    ids.push(id)
  }
  for (const { id: _, label: __, color: ___, ...e } of clipboard.characters) take(addCharacter(c, e.bodyType, shift(e.position), e.rotation.y, { ...e, position: shift(e.position) }))
  for (const { id: _, label: __, ...e } of clipboard.props) take(addProp(c, e.assetId, shift(e.position), { ...e, position: shift(e.position) }))
  for (const { id: _, label: __, ...e } of clipboard.cameras) take(addCamera(c, { ...e, screenshots: [], position: shift(e.position) }))
  commit(c)
  useDirector.getState().select(ids)
  useDirector.getState().notify(t('d3.pasted'))
}

export async function captureShot(cameraId: string | null): Promise<void> {
  const { engine, nodeId, notify } = useDirector.getState()
  if (!engine || !nodeId) return
  let c = scene()
  let id = cameraId
  if (!id) {
    const [next, created] = addCamera(c, cameraFromView())
    c = next
    id = created
    commit(c)
    engine.applyComposition(c)
  }
  const cam = c.cameras.find((e) => e.id === id)!
  const { width, height } = shotSize(c.aspectRatio)
  const blob = await engine.renderImage(id, width, height)
  notify(t('d3.uploading'))
  const label = `shot-${String(cam.screenshots.length + 1).padStart(2, '0')}`
  const imageUrl = await uploadShot(blob, `${nodeById(nodeId)?.data.name ?? ''}-${cam.label}-${label}`)
  const shot: Screenshot = {
    id: `shot-${newId()}`,
    label,
    imageUrl,
    createdAt: Date.now(),
    cameraId: id,
    hasPanorama: !!c.environment.panoramaUrl,
    panoramaSource: c.environment.panoramaUrl ? 'canvas_connection' : 'none',
  }
  const latest = scene()
  const current = latest.cameras.find((e) => e.id === id)
  if (!current) return
  commit(updateEntity<Camera>(latest, { kind: 'camera', id }, { screenshots: [...current.screenshots, shot] }))
  useDirector.setState({ selected: [id], tab: 'shots' })
  notify(t('d3.shotTaken'))
}

export function sendShots(cameraId: string, shots: Screenshot[]) {
  const { nodeId, notify } = useDirector.getState()
  const c = scene()
  const cam = c.cameras.find((e) => e.id === cameraId)
  if (!nodeId || !cam) return
  const { width, height } = shotSize(c.aspectRatio)
  for (const shot of shots) sendShotToCanvas(nodeId, cam, shot, width / height)
  notify(t('d3.sentToCanvas'))
}
