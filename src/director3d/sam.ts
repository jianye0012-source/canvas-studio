import { detectBoxes } from '../platform/vision'
import { imageDims } from '../platform/media'
import type { Character, Composition, SamSkinnedMesh, Vec3 } from './model'
import { facingYaw } from './ops'

export const BODY_MODEL = 'sam_3d_body_dinov3_bf16.safetensors'
export const DETR_MODEL = 'rt_detr_v4-x-hgnet_fp32.safetensors'
const MAX_PEOPLE = 8

const MHR_NAMES: Record<number, string> = {
  0: 'body_world', 1: 'root',
  2: 'l_upleg', 3: 'l_lowleg', 4: 'l_foot', 18: 'r_upleg', 19: 'r_lowleg', 20: 'r_foot',
  34: 'c_spine0', 35: 'c_spine1', 36: 'c_spine2', 37: 'c_spine3',
  38: 'r_clavicle', 39: 'r_uparm', 40: 'r_lowarm', 41: 'r_wrist',
  74: 'l_clavicle', 75: 'l_uparm', 76: 'l_lowarm', 77: 'l_wrist',
  110: 'c_neck', 113: 'c_head', 114: 'c_jaw',
}

interface Box { x: number; y: number; width: number; height: number }

/** People on a photo, left to right, as the vision model finds them. */
export async function detectPeople(image: string): Promise<Box[]> {
  const [w, h] = await imageDims(image)
  const found = await detectBoxes(image, 'person', w, h)
  return found.map(([x0, y0, x1, y1]) => ({ x: x0, y: y0, width: x1 - x0, height: y1 - y0 })).slice(0, MAX_PEOPLE).sort((a, b) => a.x - b.x)
}

const LOCAL_ONLY = '这项功能需要本地 3D 模型（SAM 3D Body / MoGe），云端模型渠道暂不支持。'

export function patchGlb(buf: ArrayBuffer, keepAnimation = false): { glb: Blob; info: Omit<SamSkinnedMesh, 'format' | 'url'> } {
  const view = new DataView(buf)
  const jsonLen = view.getUint32(12, true)
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)))
  const skin = g.skins?.[0]
  if (!skin) throw new Error('SAM 3D Body returned a mesh without a skeleton')
  const jointNames: string[] = skin.joints.map((node: number, i: number) => (g.nodes[node].name = MHR_NAMES[i] ?? `mhr_${String(i).padStart(3, '0')}`))
  if (!keepAnimation) delete g.animations
  const prim = g.meshes[0].primitives[0]
  const pos = g.accessors[prim.attributes.POSITION]
  const json = new TextEncoder().encode(JSON.stringify(g))
  const padded = new Uint8Array(Math.ceil(json.length / 4) * 4).fill(0x20)
  padded.set(json)
  const rest = new Uint8Array(buf, 20 + jsonLen)
  const head = new DataView(new ArrayBuffer(20))
  head.setUint32(0, 0x46546c67, true)
  head.setUint32(4, 2, true)
  head.setUint32(8, 20 + padded.length + rest.length, true)
  head.setUint32(12, padded.length, true)
  head.setUint32(16, 0x4e4f534a, true)
  return {
    glb: new Blob([head.buffer, padded, rest], { type: 'model/gltf-binary' }),
    info: {
      rig: 'mhr', jointNames, jointCount: jointNames.length, vertexCount: pos.count,
      faceCount: prim.indices != null ? Math.round(g.accessors[prim.indices].count / 3) : undefined, height: +(pos.max[1] - pos.min[1]).toFixed(3),
    },
  }
}

/** 3D bodies from a photo: ComfyReel ran SAM 3D Body locally; there is no cloud model for it, so the director keeps its mannequins. */
export async function reconstructBodies(_image: string, _boxes: (Box | null)[]): Promise<(SamSkinnedMesh | null)[]> {
  throw new Error(LOCAL_ONLY)
}

export async function boxesFor(image: string, bboxes: ([number, number, number, number] | undefined)[]): Promise<(Box | null)[]> {
  const [w, h] = await imageDims(image)
  const pixel = ([x1, y1, x2, y2]: [number, number, number, number]): Box => ({
    x: Math.round(x1 * w), y: Math.round(y1 * h), width: Math.max(1, Math.round((x2 - x1) * w)), height: Math.max(1, Math.round((y2 - y1) * h)),
  })
  if (bboxes.every(Boolean)) return bboxes.map((b) => pixel(b!))
  const found = await detectPeople(image)
  let next = 0
  return bboxes.map((b) => (b ? pixel(b) : found[next++] ?? null))
}

export function withMeshes(c: Composition, ids: string[], meshes: (SamSkinnedMesh | null)[], camera?: Vec3): Composition {
  const byId = new Map(ids.map((id, i) => [id, meshes[i]]))
  return {
    ...c,
    characters: c.characters.map((ch): Character => {
      const mesh = byId.get(ch.id)
      if (!mesh) return ch
      return {
        ...ch, bodyType: 'mannequin', modelName: 'SAM 3D Body', modelUrl: mesh.url, samSkinnedMesh: mesh, samBoneAdjustments: {}, poseSkeleton: undefined,
        scale: { x: 1, y: 1, z: 1 }, rotation: { ...ch.rotation, y: camera ? facingYaw(ch.position, camera) : 0 }, useMannequin: false,
      }
    }),
  }
}
