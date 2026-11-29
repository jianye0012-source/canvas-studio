import { t } from '../platform/i18n'
import {
  CHARACTER_COLORS, DEFAULT_JOINT_ANGLES, MAIN_CAMERA_ID, cloneAngles, newCamera, newComposition, newId, vec,
  type BodyType, type Camera, type Character, type Composition, type EmptyObject, type EntityRef, type Group, type Prop, type PropAssetId, type Vec3,
} from './model'
import { DEFAULT_PROP_COLOR, bodyPreset } from './presets'

const letters = (i: number): string => (i < 26 ? String.fromCharCode(65 + i) : letters(Math.floor(i / 26) - 1) + letters(i % 26))

function uniqueLabel(used: string[], make: (i: number) => string, from = 0): string {
  const taken = new Set(used)
  let i = from
  // at most one more try than there are names: a name maker that ignores its number cannot loop forever
  while (taken.has(make(i)) && i <= from + used.length) i++
  return make(i)
}

const characterLabel = (c: Composition) => uniqueLabel(c.characters.map((e) => e.label), (i) => t('d3.characterLabel', letters(i)), c.characters.length)
/** A prop is named after what it is (沙发, 圆桌, 聚光灯), with a number only once that name is taken. */
function propLabel(c: Composition, assetId: PropAssetId): string {
  const base = t(`d3.prop.${assetId}`)
  const used = new Set(c.props.map((e) => e.label))
  if (!used.has(base)) return base
  for (let n = 2; n <= used.size + 1; n++) if (!used.has(t('d3.propNumbered', base, n))) return t('d3.propNumbered', base, n)
  return t('d3.propNumbered', base, used.size + 2)
}
/** A new camera takes the lowest free number, so a renamed or template camera does not make the numbering skip. */
const cameraLabel = (c: Composition) => uniqueLabel(c.cameras.map((e) => e.label), (i) => t('d3.cameraLabel', i + 1))
const emptyLabel = (c: Composition) => uniqueLabel(c.emptyObjects.map((e) => e.label), (i) => t('d3.emptyLabel', i + 1), c.emptyObjects.length)
const groupLabel = (c: Composition, characters: boolean) =>
  uniqueLabel(c.characterGroups.map((e) => e.label), (i) => t(characters ? 'd3.characterGroupLabel' : 'd3.groupLabel', i + 1), c.characterGroups.length)

export const facingYaw = (from: Vec3, to: Vec3) => Math.round((Math.atan2(to.x - from.x, to.z - from.z) * 180) / Math.PI * 10) / 10

export function lookAtRotation(p: Vec3, target: Vec3): Vec3 {
  const [dx, dy, dz] = [target.x - p.x, target.y - p.y, target.z - p.z]
  return { x: (-Math.atan2(dy, Math.hypot(dx, dz)) * 180) / Math.PI, y: (Math.atan2(dx, dz) * 180) / Math.PI, z: 0 }
}

function newCharacter(c: Composition, body: BodyType, at: Vec3 = vec(), yaw = 0, patch: Partial<Character> = {}): Character {
  const preset = bodyPreset(body)
  return {
    id: newId(), label: characterLabel(c), color: CHARACTER_COLORS[c.characters.length % CHARACTER_COLORS.length], bodyType: body,
    pose: 'stand', jointAngles: cloneAngles(DEFAULT_JOINT_ANGLES), position: { ...at }, rotation: vec(0, yaw, 0),
    scale: vec(preset.scale, preset.scale, preset.scale), uniformScale: 1, shadowEnabled: true, visible: true, locked: false, ...patch,
  }
}

/** What a desk opened for the first time holds: the main camera and one person at the origin in front of it. */
export const starterComposition = (cameraLabel: string): Composition => addCharacter(newComposition(cameraLabel), 'mannequin')[0]

const ROOM = 0.9
const STEP = 1
const PROP_ROOM = 1.2

/** The nearest spot to `at` on the floor that stands clear of every person in the scene: beside them along x first, then in front or behind. */
export function besideOthers(c: Composition, at: Vec3): Vec3 {
  const free = (x: number, z: number) => c.characters.every((o) => Math.hypot(o.position.x - x, o.position.z - z) >= ROOM)
  for (let ring = 0; ring <= 8; ring++) {
    const tries = ring === 0 ? [[0, 0]] : [[ring, 0], [-ring, 0], [0, ring], [0, -ring], [ring, ring], [-ring, ring], [ring, -ring], [-ring, -ring]]
    for (const [dx, dz] of tries) if (free(at.x + dx * STEP, at.z + dz * STEP)) return { x: at.x + dx * STEP, y: at.y, z: at.z + dz * STEP }
  }
  return at
}

/** The nearest floor spot to `at` clear of every person and standing prop; a light is kept clear of the other lights only, as it hangs above. */
export function clearOfAll(c: Composition, at: Vec3, light = false): Vec3 {
  const lit = (p: Prop) => p.assetId === 'light_point' || p.assetId === 'light_spot'
  const props = c.props.filter((p) => p.visible !== false && lit(p) === light)
  const free = (x: number, z: number) => (light || c.characters.every((o) => Math.hypot(o.position.x - x, o.position.z - z) >= ROOM))
    && props.every((p) => Math.hypot(p.position.x - x, p.position.z - z) >= PROP_ROOM * Math.max(1, p.uniformScale ?? 1))
  for (let ring = 0; ring <= 8; ring++) {
    const tries = ring === 0 ? [[0, 0]] : [[ring, 0], [-ring, 0], [0, ring], [0, -ring], [ring, ring], [-ring, ring], [ring, -ring], [-ring, -ring]]
    for (const [dx, dz] of tries) if (free(at.x + dx * STEP, at.z + dz * STEP)) return { x: at.x + dx * STEP, y: at.y, z: at.z + dz * STEP }
  }
  return at
}

export function addCharacter(c: Composition, body: BodyType, at?: Vec3, yaw?: number, patch?: Partial<Character>): [Composition, string] {
  const character = newCharacter(c, body, at, yaw, patch)
  return [{ ...c, characters: [...c.characters, character] }, character.id]
}

function addCharacters(c: Composition, list: Partial<Character>[]): [Composition, string[]] {
  let next = c
  const ids: string[] = []
  for (const patch of list) {
    const [after, id] = addCharacter(next, patch.bodyType ?? 'mannequin', patch.position, patch.rotation?.y, patch)
    next = after
    ids.push(id)
  }
  return [next, ids]
}

export function addProp(c: Composition, assetId: PropAssetId, at: Vec3 = vec(), patch: Partial<Prop> = {}): [Composition, string] {
  const prop: Prop = {
    id: newId(), label: propLabel(c, assetId), assetId, position: { ...at }, rotation: vec(), scale: vec(1, 1, 1), uniformScale: 1,
    color: DEFAULT_PROP_COLOR, visible: true, locked: false, ...patch,
  }
  return [{ ...c, props: [...c.props, prop] }, prop.id]
}

export function addCamera(c: Composition, patch: Partial<Camera> = {}): [Composition, string] {
  const camera = newCamera(cameraLabel(c), patch)
  return [{ ...c, cameras: [...c.cameras, camera] }, camera.id]
}

export function addEmptyObject(c: Composition, at: Vec3 = vec()): [Composition, string] {
  const empty: EmptyObject = { id: newId(), label: emptyLabel(c), position: { ...at }, visible: true, locked: false }
  return [{ ...c, emptyObjects: [...c.emptyObjects, empty] }, empty.id]
}

const LISTS = { character: 'characters', prop: 'props', camera: 'cameras', emptyObject: 'emptyObjects', group: 'characterGroups' } as const

export function updateEntity<T extends object>(c: Composition, ref: EntityRef, patch: Partial<T>): Composition {
  const key = LISTS[ref.kind]
  return { ...c, [key]: (c[key] as { id: string }[]).map((e) => (e.id === ref.id ? { ...e, ...patch } : e)) }
}

export function removeEntities(c: Composition, ids: string[]): Composition {
  const gone = new Set(ids.filter((id) => id !== MAIN_CAMERA_ID || c.cameras[0]?.id !== id))
  const groups = c.characterGroups
    .filter((g) => !gone.has(g.id))
    .map((g) => ({ ...g, members: g.members.filter((m) => !gone.has(m.id)), characterIds: g.characterIds.filter((id) => !gone.has(id)) }))
    .filter((g) => g.members.length >= 2)
  const keep = <T extends { id: string }>(list: T[]) => list.filter((e) => !gone.has(e.id))
  const anim = c.animation
  const live = <T extends { targetId: string }>(tracks: T[]) => tracks.filter((tr) => !gone.has(tr.targetId))
  return {
    ...c,
    characters: keep(c.characters),
    props: keep(c.props),
    emptyObjects: keep(c.emptyObjects),
    characterGroups: groups,
    cameras: keep(c.cameras).map((cam) => ({
      ...cam,
      lookAtTarget: gone.has(cam.lookAtTarget) ? '' : cam.lookAtTarget,
      followTargetId: cam.followTargetId && gone.has(cam.followTargetId) ? undefined : cam.followTargetId,
    })),
    animation: { ...anim, characterTracks: live(anim.characterTracks), propTracks: live(anim.propTracks), cameraTracks: live(anim.cameraTracks), groupTracks: live(anim.groupTracks) },
  }
}

export function groupEntities(c: Composition, refs: EntityRef[]): [Composition, string] | null {
  const members = refs.filter((r) => r.kind !== 'group' && !c.characterGroups.some((g) => g.members.some((m) => m.id === r.id))) as Group['members']
  if (members.length < 2) return null
  const characterIds = members.filter((m) => m.kind === 'character').map((m) => m.id)
  const group: Group = { id: newId(), label: groupLabel(c, characterIds.length === members.length), members, characterIds }
  return [{ ...c, characterGroups: [...c.characterGroups, group] }, group.id]
}

export function ungroup(c: Composition, ids: string[]): Composition {
  return { ...c, characterGroups: c.characterGroups.filter((g) => !ids.includes(g.id)) }
}

export function addCrowd(c: Composition, rows: number, cols: number, spacing: number, at: Vec3, yaw: number): [Composition, string] {
  const spots = Array.from({ length: rows * cols }, (_, i) => ({
    x: at.x + ((i % cols) - (cols - 1) / 2) * spacing, y: at.y, z: at.z + (Math.floor(i / cols) - (rows - 1) / 2) * spacing,
  }))
  const [next, ids] = addCharacters(c, spots.map((position) => ({ position, rotation: vec(0, yaw, 0) })))
  if (ids.length < 2) return [next, ids[0]]
  const group: Group = { id: newId(), label: t('d3.crowdGroup', rows, cols), members: ids.map((id) => ({ kind: 'character', id })), characterIds: ids }
  return [{ ...next, characterGroups: [...next.characterGroups, group] }, group.id]
}
