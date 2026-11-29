import * as THREE from 'three'

import { buildLight, isLight } from './lighting'
import type { PropAssetId } from './model'

type Part = [geometry: THREE.BufferGeometry, x: number, y: number, z: number, rx?: number, ry?: number, rz?: number]

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d)
const cyl = (rt: number, rb: number, h: number, seg = 24) => new THREE.CylinderGeometry(rt, rb, h, seg)
const sph = (r: number) => new THREE.SphereGeometry(r, 24, 16)
const H = Math.PI / 2

function legs(w: number, d: number, h: number, t: number): Part[] {
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => [box(t, h, t), (sx * (w - t)) / 2, h / 2, (sz * (d - t)) / 2])
}

function stairs(): Part[] {
  return Array.from({ length: 6 }, (_, i) => [box(1.2, 0.18 * (i + 1), 0.3), 0, (0.18 * (i + 1)) / 2, -0.75 + i * 0.3] as Part)
}

const BUILDERS: Record<Exclude<PropAssetId, 'model' | 'image_board' | 'light_point' | 'light_spot'>, () => Part[]> = {
  mesh_cube: () => [[box(1, 1, 1), 0, 0.5, 0]],
  mesh_sphere: () => [[sph(0.5), 0, 0.5, 0]],
  mesh_cylinder: () => [[cyl(0.5, 0.5, 1, 32), 0, 0.5, 0]],
  mesh_torus: () => [[new THREE.TorusGeometry(0.4, 0.15, 16, 40), 0, 0.55, 0]],
  mesh_cone: () => [[new THREE.ConeGeometry(0.5, 1, 32), 0, 0.5, 0]],
  mesh_pyramid: () => [[new THREE.ConeGeometry(0.6, 1, 4), 0, 0.5, 0, 0, Math.PI / 4, 0]],
  chair: () => [...legs(0.45, 0.45, 0.43, 0.04), [box(0.47, 0.05, 0.47), 0, 0.455, 0], [box(0.47, 0.45, 0.04), 0, 0.7, -0.215]],
  sofa: () => [[box(1.8, 0.4, 0.8), 0, 0.2, 0], [box(1.8, 0.45, 0.2), 0, 0.62, -0.3], [box(0.2, 0.25, 0.8), -0.8, 0.52, 0], [box(0.2, 0.25, 0.8), 0.8, 0.52, 0]],
  square_table: () => [...legs(0.9, 0.9, 0.72, 0.05), [box(0.9, 0.04, 0.9), 0, 0.74, 0]],
  round_table: () => [[cyl(0.45, 0.45, 0.04, 40), 0, 0.74, 0], [cyl(0.04, 0.04, 0.72), 0, 0.36, 0], [cyl(0.25, 0.25, 0.03, 32), 0, 0.015, 0]],
  wall_2m: () => [[box(2, 2.5, 0.15), 0, 1.25, 0]],
  wall_3m: () => [[box(3, 2.5, 0.15), 0, 1.25, 0]],
  column: () => [[cyl(0.22, 0.22, 2.8, 32), 0, 1.5, 0], [box(0.6, 0.1, 0.6), 0, 0.05, 0], [box(0.6, 0.1, 0.6), 0, 2.95, 0]],
  staircase: stairs,
  tree_small: () => [[cyl(0.08, 0.1, 1), 0, 0.5, 0], [new THREE.ConeGeometry(0.6, 1.2, 12), 0, 1.4, 0], [new THREE.ConeGeometry(0.45, 0.9, 12), 0, 1.9, 0]],
  tree_large: () => [
    [cyl(0.15, 0.2, 1.6), 0, 0.8, 0],
    [new THREE.ConeGeometry(1.2, 1.8, 12), 0, 2.2, 0],
    [new THREE.ConeGeometry(0.95, 1.5, 12), 0, 3, 0],
    [new THREE.ConeGeometry(0.65, 1.2, 12), 0, 3.7, 0],
  ],
  rock: () => [[new THREE.DodecahedronGeometry(0.5, 0), 0, 0.35, 0, 0.3, 0.5, 0.2]],
  bush: () => [[sph(0.45), 0, 0.4, 0], [sph(0.35), 0.35, 0.3, 0.1], [sph(0.32), -0.3, 0.3, -0.1]],
  car: () => [
    [box(1.8, 0.6, 4.2), 0, 0.6, 0], [box(1.6, 0.55, 2.2), 0, 1.17, -0.2],
    ...[[-0.85, 1.35], [0.85, 1.35], [-0.85, -1.35], [0.85, -1.35]].map(([x, z]) => [cyl(0.35, 0.35, 0.25), x, 0.35, z, 0, 0, H] as Part),
  ],
  bicycle: () => [
    [new THREE.TorusGeometry(0.33, 0.03, 8, 32), 0, 0.35, 0.52, 0, H, 0], [new THREE.TorusGeometry(0.33, 0.03, 8, 32), 0, 0.35, -0.52, 0, H, 0],
    [box(0.04, 0.04, 0.95), 0, 0.62, 0], [box(0.04, 0.5, 0.04), 0, 0.5, -0.15], [box(0.22, 0.05, 0.08), 0, 0.78, -0.15], [box(0.5, 0.04, 0.04), 0, 0.95, 0.45],
  ],
  streetlamp: () => [[cyl(0.06, 0.09, 3.6), 0, 1.8, 0], [box(0.6, 0.08, 0.08), 0.25, 3.55, 0], [box(0.3, 0.12, 0.25), 0.5, 3.48, 0], [cyl(0.2, 0.25, 0.1), 0, 0.05, 0]],
  bench: () => [[box(1.6, 0.06, 0.45), 0, 0.45, 0], [box(1.6, 0.4, 0.05), 0, 0.72, -0.2], [box(0.06, 0.45, 0.4), -0.7, 0.225, 0], [box(0.06, 0.45, 0.4), 0.7, 0.225, 0]],
  trash_bin: () => [[cyl(0.25, 0.22, 0.8, 24), 0, 0.4, 0], [cyl(0.27, 0.27, 0.05, 24), 0, 0.82, 0]],
  arrow: () => [[box(0.12, 0.02, 0.8), 0, 0.01, -0.2], [new THREE.ConeGeometry(0.22, 0.4, 3), 0, 0.01, 0.4, H, 0, 0]],
  area_marker: () => [[new THREE.RingGeometry(0.9, 1, 48), 0, 0.01, 0, -H, 0, 0], [new THREE.CircleGeometry(0.9, 48), 0, 0.005, 0, -H, 0, 0]],
}

export function buildProp(assetId: PropAssetId, material: THREE.Material, image?: THREE.Texture): THREE.Group {
  const group = new THREE.Group()
  if (assetId === 'image_board') {
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.9), image ? new THREE.MeshBasicMaterial({ map: image, side: THREE.DoubleSide }) : material)
    board.position.y = 1.2
    group.add(board, new THREE.Mesh(box(0.05, 0.75, 0.05), material).translateY(0.375))
    return group
  }
  if (assetId === 'model') return group
  if (isLight(assetId)) return buildLight(assetId, material)
  for (const [geometry, x, y, z, rx = 0, ry = 0, rz = 0] of BUILDERS[assetId]()) {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
  }
  return group
}
