import * as THREE from 'three'

export const HELPER_LAYER = 1

export function onHelperLayer<T extends THREE.Object3D>(object: T): T {
  object.traverse((o) => o.layers.set(HELPER_LAYER))
  return object
}

export function makeLabel(text: string, height = 0.22, screen = false): THREE.Sprite {
  const canvas = document.createElement('canvas')
  const g = canvas.getContext('2d')!
  const font = 'bold 44px "PingFang SC", "Microsoft YaHei", sans-serif'
  g.font = font
  canvas.width = Math.ceil(g.measureText(text).width) + 36
  canvas.height = 64
  g.font = font
  g.fillStyle = 'rgba(40, 40, 40, 0.82)'
  g.beginPath()
  g.roundRect(0, 0, canvas.width, canvas.height, 10)
  g.fill()
  g.fillStyle = '#fff'
  g.textBaseline = 'middle'
  g.fillText(text, 18, 34)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, sizeAttenuation: !screen }))
  sprite.scale.set((height * canvas.width) / canvas.height, height, 1)
  sprite.renderOrder = 10
  sprite.userData.text = text
  sprite.userData.size = new THREE.Vector2(sprite.scale.x, sprite.scale.y)
  return sprite
}

export function disposeObject(object: THREE.Object3D) {
  object.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    for (const m of [mesh.material ?? []].flat() as THREE.Material[]) {
      ;(m as THREE.SpriteMaterial).map?.dispose()
      m.dispose()
    }
  })
}

export function cameraMarker(): THREE.Group {
  const group = new THREE.Group()
  const material = new THREE.MeshBasicMaterial({ color: '#9ec5ff' })
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.2), material)
  body.position.z = 0.1
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.08, 16), material)
  lens.rotation.x = Math.PI / 2
  lens.position.z = -0.04
  const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: '#5ddcff', transparent: true, opacity: 0.55 }))
  lines.name = 'frustum'
  lines.raycast = () => {}
  group.add(body, lens, lines)
  return onHelperLayer(group)
}

export function updateFrustum(marker: THREE.Object3D, fov: number, aspect: number, depth = 0.8) {
  const lines = marker.getObjectByName('frustum') as THREE.LineSegments
  const h = Math.tan(THREE.MathUtils.degToRad(fov / 2)) * depth
  const w = h * aspect
  const c = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [x, y, -depth])
  const pts = c.flatMap((p, i) => [0, 0, 0, ...p, ...p, ...c[(i + 1) % 4]])
  lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
}

export function selectionRing(radius = 0.5): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.9, radius, 48),
    new THREE.MeshBasicMaterial({ color: '#5b8cff', transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.01
  return onHelperLayer(ring)
}

export function jointDot(): THREE.Mesh {
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), new THREE.MeshBasicMaterial({ color: '#5ddcff', depthTest: false, transparent: true, opacity: 0.9 }))
  dot.renderOrder = 11
  return onHelperLayer(dot)
}

export function emptyMarker(): THREE.Object3D {
  const group = new THREE.Group()
  const axes = new THREE.AxesHelper(0.4)
  axes.raycast = () => {}
  group.add(axes, new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: '#f5c542', wireframe: true })))
  return onHelperLayer(group)
}
