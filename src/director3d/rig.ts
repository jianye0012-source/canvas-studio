import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'

import { proceduralHuman } from './fallbackHuman'
import { loadScene } from './loaders'
import type { BoneAdjustments, Joint, JointAngles } from './model'
import type { BodyPreset, Proportions } from './presets'

const SCENE3D = '/comfyreel/scene3d'
const HUMAN_HEIGHT = 1.75

const JOINT_BONES: Record<Joint, string[][]> = {
  body: [['pelvis'], ['hips'], ['hip'], ['root']],
  torso: [['spine_01', 'spine_02', 'spine_03'], ['upperchest'], ['chest'], ['spine2'], ['spine1'], ['spine']],
  head: [['neck_01', 'head'], ['head']],
  l_arm: [['upperarm_l'], ['leftupperarm'], ['leftarm'], ['lupperarm'], ['larm'], ['upperarml'], ['arml']],
  r_arm: [['upperarm_r'], ['rightupperarm'], ['rightarm'], ['rupperarm'], ['rarm'], ['upperarmr'], ['armr']],
  l_elbow: [['lowerarm_l'], ['leftforearm'], ['leftlowerarm'], ['lforearm'], ['llowerarm'], ['forearml'], ['lowerarml']],
  r_elbow: [['lowerarm_r'], ['rightforearm'], ['rightlowerarm'], ['rforearm'], ['rlowerarm'], ['forearmr'], ['lowerarmr']],
  l_leg: [['thigh_l'], ['leftupleg'], ['leftupperleg'], ['leftthigh'], ['lupleg'], ['lupperleg'], ['lthigh'], ['uplegl'], ['upperlegl'], ['thighl']],
  r_leg: [['thigh_r'], ['rightupleg'], ['rightupperleg'], ['rightthigh'], ['rupleg'], ['rupperleg'], ['rthigh'], ['uplegr'], ['upperlegr'], ['thighr']],
  l_knee: [['calf_l'], ['leftleg'], ['leftlowerleg'], ['leftcalf'], ['lleg'], ['llowerleg'], ['lcalf'], ['legl'], ['lowerlegl'], ['calfl']],
  r_knee: [['calf_r'], ['rightleg'], ['rightlowerleg'], ['rightcalf'], ['rleg'], ['rlowerleg'], ['rcalf'], ['legr'], ['lowerlegr'], ['calfr']],
}
const SHARE: Partial<Record<Joint, number[]>> = { torso: [0.35, 0.35, 0.3], head: [0.4, 0.6] }
const LIMB_CHILD = { l_arm: 'l_elbow', r_arm: 'r_elbow', l_leg: 'l_knee', r_leg: 'r_knee' } as const
const LIMB_OF: Partial<Record<Joint, keyof typeof LIMB_CHILD>> = { l_elbow: 'l_arm', r_elbow: 'r_arm', l_knee: 'l_leg', r_knee: 'r_leg' }
const FEET = ['foot_l', 'foot_r', 'ball_l', 'ball_r', 'ball_leaf_l', 'ball_leaf_r']
const CONTACTS: Record<string, number> = { calf_l: 0.06, calf_r: 0.06, hand_l: 0.04, hand_r: 0.04, pelvis: 0.1, head: 0.12 }
const HEAD_REST = 8
const HIPS = ['thigh_l', 'thigh_r']
const HIP_DEPTH = 0.1
const ARM_CLEARANCE = 4
const DOWN = new THREE.Vector3(0, -1, 0)
const X_AXIS = new THREE.Vector3(1, 0, 0)
const Z_AXIS = new THREE.Vector3(0, 0, 1)
const D2R = THREE.MathUtils.DEG2RAD

const norm = (name: string) => name.toLowerCase().replace(/[^a-z0-9_]/g, '')

const SAME: Proportions = { head: 1, neck: 1, torso: 1, chest: 1, arms: 1, legs: 1, thick: 1, hands: 1, feet: 1 }

/** Each part's own size along its own axes (y runs along the bone). */
function partSizes(p: Proportions): [string[], THREE.Vector3][] {
  const v = (x: number, y: number, z = x) => new THREE.Vector3(x, y, z)
  return [
    [['spine_01', 'spine_02', 'spine_03'], v(p.chest, p.torso)],
    [['neck_01'], v(Math.max(p.thick, 1), p.neck)],
    [['head'], v(p.head, p.head)],
    [['clavicle_l', 'clavicle_r'], v(1, p.chest)],
    [['upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r'], v(p.thick, p.arms)],
    [['hand_l', 'hand_r'], v(p.hands, p.hands)],
    [['thigh_l', 'thigh_r', 'calf_l', 'calf_r'], v(p.thick, p.legs)],
    [['foot_l', 'foot_r'], v(p.feet, p.feet)],
  ]
}

export const assets = { missing: false }

export function loadHuman(model: string): Promise<THREE.Object3D | null> {
  return loadScene(`${SCENE3D}/models/${model}.glb`, 'glb').catch(() => {
    assets.missing = true
    return null
  })
}

interface Bound { bone: THREE.Bone; bind: THREE.Quaternion; frame: THREE.Quaternion; share: number }

export class Rig {
  readonly object = new THREE.Group()
  readonly model: THREE.Object3D
  readonly bones = new Map<string, THREE.Bone>()
  private joints = new Map<Joint, Bound[]>()
  private align = new Map<Joint, THREE.Quaternion>()
  private contacts: { bone: THREE.Bone; clearance: number }[] = []
  private materials: THREE.MeshStandardMaterial[] = []
  private rest = new Map<string, { bone: THREE.Bone; q: THREE.Quaternion; p: THREE.Vector3 }>()
  private base = 0
  /** How far below the hip joints the seat of a sitting body is, in the rig's own units (a 1.75 m body). */
  private hipDepth: number

  constructor(template: THREE.Object3D | null, body: BodyPreset, tint = true, fit = true) {
    this.model = template ? cloneSkinned(template) : proceduralHuman()
    this.hipDepth = HIP_DEPTH * (body.shape?.thick ?? 1)
    this.model.traverse((o) => {
      if ((o as THREE.Bone).isBone) {
        this.bones.set(norm(o.name), o as THREE.Bone)
        this.rest.set(o.name, { bone: o as THREE.Bone, q: o.quaternion.clone(), p: o.position.clone() })
      }
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      mesh.castShadow = true
      mesh.frustumCulled = false
      if (!tint) return
      if (/eye/i.test(mesh.name)) {
        mesh.visible = false
        return
      }
      const material = new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.05 })
      this.materials.push(material)
      mesh.material = material
    })
    this.object.add(this.model)
    this.bindJoints()
    this.model.scale.set(body.width, 1, 1 + (body.width - 1) * 0.6)
    if (body.shape) this.proportion({ ...SAME, ...body.shape })
    this.object.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(this.model)
    const k = fit ? HUMAN_HEIGHT / Math.max(box.max.y - box.min.y, 0.01) : 1
    this.model.scale.multiplyScalar(k)
    this.base = -box.min.y * k
    this.model.position.y = this.base
    this.object.updateMatrixWorld(true)
    for (const name of FEET) {
      const bone = this.bones.get(name)
      if (bone) this.contacts.push({ bone, clearance: this.localY(bone) })
    }
    for (const [name, clearance] of Object.entries(CONTACTS)) {
      const bone = this.bones.get(name)
      if (bone) this.contacts.push({ bone, clearance })
    }
  }

  /**
   * Scales each part to its own size without passing it on: a part is stretched in the skin around its own bone (its bind matrix takes
   * the scale), and only the joints it carries move, to the ends of the scaled part. Scaling the bones themselves sheared every part
   * hung at an angle under a stretched one: the two-head body's head, hands and feet came out as flat blades seen from the side.
   */
  private proportion(p: Proportions) {
    const own = new Map<THREE.Bone, THREE.Vector3>()
    for (const [names, size] of partSizes(p)) for (const name of names) {
      const bone = this.bones.get(name)
      if (bone) own.set(bone, size)
    }
    const sizes = new Map<THREE.Bone, THREE.Vector3>()
    const visit = (o: THREE.Object3D, inherited: THREE.Vector3) => {
      const b = o as THREE.Bone
      const size = (b.isBone && own.get(b)) || inherited
      if (b.isBone) {
        sizes.set(b, size)
        for (const child of b.children) if ((child as THREE.Bone).isBone) child.position.multiply(size)
      }
      for (const child of o.children) visit(child, size)
    }
    visit(this.model, new THREE.Vector3(1, 1, 1))
    for (const r of this.rest.values()) r.p.copy(r.bone.position)
    const meshes: THREE.SkinnedMesh[] = []
    this.model.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh)
    })
    for (const skeleton of new Set(meshes.map((m) => m.skeleton))) {
      skeleton.boneInverses = skeleton.bones.map((bone, i) => {
        const size = sizes.get(bone)
        return size ? new THREE.Matrix4().makeScale(size.x, size.y, size.z).multiply(skeleton.boneInverses[i]) : skeleton.boneInverses[i]
      })
    }
    this.model.updateMatrixWorld(true)
    for (const mesh of meshes) {
      mesh.computeBoundingBox()
      mesh.computeBoundingSphere()
    }
  }

  private find(joint: Joint): THREE.Bone[] {
    for (const names of JOINT_BONES[joint]) {
      const found = names.map((n) => this.bones.get(n))
      if (found.every(Boolean)) return found as THREE.Bone[]
    }
    for (const [name] of JOINT_BONES[joint]) {
      const hit = [...this.bones.entries()].find(([k]) => k.replace(/_/g, '').includes(name.replace(/_/g, '')))
      if (hit) return [hit[1]]
    }
    return []
  }

  private bindJoints() {
    this.model.updateMatrixWorld(true)
    const inv = this.model.getWorldQuaternion(new THREE.Quaternion()).invert()
    const frame = (o: THREE.Object3D) => inv.clone().multiply(o.getWorldQuaternion(new THREE.Quaternion()))
    const at = (o: THREE.Object3D) => this.model.worldToLocal(o.getWorldPosition(new THREE.Vector3()))
    for (const joint of Object.keys(JOINT_BONES) as Joint[]) {
      const share = SHARE[joint] ?? [1]
      this.joints.set(joint, this.find(joint).map((bone, i) => ({ bone, bind: bone.quaternion.clone(), frame: frame(bone), share: share[i] ?? share[0] })))
    }
    for (const [limb, child] of Object.entries(LIMB_CHILD) as [Joint, Joint][]) {
      const upper = this.joints.get(limb)?.[0]?.bone
      const lower = this.joints.get(child)?.[0]?.bone
      if (upper && lower) this.align.set(limb, new THREE.Quaternion().setFromUnitVectors(at(lower).sub(at(upper)).normalize(), DOWN))
    }
  }

  private localY(bone: THREE.Bone): number {
    return this.object.worldToLocal(bone.getWorldPosition(new THREE.Vector3())).y
  }

  setColor(color: string) {
    for (const m of this.materials) m.color.set(color)
  }

  private rotation(joint: Joint, a: JointAngles): THREE.Quaternion {
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    if (joint === 'body') return q.setFromEuler(e.set(-a.body.bend * D2R, a.body.turn * D2R, -a.body.tilt * D2R, 'YXZ'))
    if (joint === 'torso') return q.setFromEuler(e.set(a.torso.bend * D2R, a.torso.turn * D2R, -a.torso.tilt * D2R, 'YXZ'))
    if (joint === 'head') return q.setFromEuler(e.set((a.head.nod + HEAD_REST) * D2R, a.head.turn * D2R, -a.head.tilt * D2R, 'YXZ'))
    const limb = LIMB_OF[joint]
    if (limb) {
      const d = this.align.get(limb) ?? q.clone()
      const bend = a[joint as 'l_elbow'].bend * D2R
      const hinge = joint.endsWith('knee') ? q.setFromAxisAngle(X_AXIS, bend) : q.setFromAxisAngle(Z_AXIS, joint[0] === 'l' ? -bend : bend)
      return d.clone().invert().multiply(hinge).multiply(d)
    }
    const v = a[joint as 'l_arm']
    const side = joint[0] === 'l' ? 1 : -1
    const arm = joint.endsWith('arm')
    const out = v.straddle + (arm ? ARM_CLEARANCE : 0)
    const r = q.setFromEuler(e.set(-v.raise * D2R, side * v.turn * D2R, side * out * D2R, 'ZXY')).multiply(this.align.get(joint) ?? new THREE.Quaternion())
    return arm ? r : this.rotation('body', a).multiply(r)
  }

  boneNames(): string[] {
    return [...this.rest.keys()]
  }

  adjust(adjustments: BoneAdjustments = {}, posed = false) {
    const driven = new Set(posed ? [...this.joints.entries()].filter(([j]) => j !== 'body').flatMap(([, b]) => b.map((x) => x.bone)) : [])
    const scale = this.object.getWorldScale(new THREE.Vector3()).x
    for (const [name, { bone, q, p }] of this.rest) {
      if (!driven.has(bone)) bone.quaternion.copy(q)
      bone.position.copy(p)
      const adj = adjustments[name]
      if (!adj) continue
      const r = adj.rotation
      bone.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(r.x * D2R, r.y * D2R, r.z * D2R)))
      const k = scale / Math.max(bone.parent!.getWorldScale(new THREE.Vector3()).x, 1e-6)
      bone.position.add(new THREE.Vector3(adj.translation.x, adj.translation.y, adj.translation.z).multiplyScalar(k))
    }
  }

  /** `seat` is the height of a seat under a sitting body, in the rig's units: a body whose hips would sink into it is raised onto it. */
  pose(a: JointAngles, adjustments?: BoneAdjustments, seat?: number) {
    for (const [joint, bound] of this.joints) {
      if (joint === 'body') continue
      const full = this.rotation(joint, a)
      for (const b of bound) {
        const r = new THREE.Quaternion().slerp(full, b.share)
        b.bone.quaternion.copy(b.bind).multiply(b.frame.clone().invert().multiply(r).multiply(b.frame))
      }
    }
    this.adjust(adjustments, true)
    this.model.position.y = this.base
    this.object.updateMatrixWorld(true)
    const lowest = Math.min(...this.contacts.map((c) => this.localY(c.bone) - c.clearance))
    if (Number.isFinite(lowest)) this.model.position.y = this.base - lowest
    const hips = HIPS.map((n) => this.bones.get(n)).filter((b): b is THREE.Bone => !!b)
    if (seat === undefined || !hips.length) return
    this.object.updateMatrixWorld(true)
    const sink = seat - (Math.min(...hips.map((b) => this.localY(b))) - this.hipDepth)
    if (sink > 0) this.model.position.y += sink
  }

  jointBones(): THREE.Bone[] {
    return [...this.joints.values()].flatMap((b) => b.slice(-1).map((x) => x.bone))
  }

  dispose() {
    for (const m of this.materials) m.dispose()
  }
}
