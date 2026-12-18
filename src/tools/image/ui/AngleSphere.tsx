import { useEffect, useRef, type PointerEvent } from 'react'
import * as THREE from 'three'

interface Props { src: string; h: number; v: number; zoom: number; wide: boolean; onStart: () => void; onDrag: (dx: number, dy: number) => void; onEnd: () => void }

const FOV = 32
const WIDE_FOV = 55
const EYE = new THREE.Vector3(1.6, 1.5, 4.4)

export default function AngleSphere({ src, h, v, zoom, wide, onStart, onDrag, onEnd }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const draw = useRef<((h: number, v: number, zoom: number, wide: boolean) => void) | null>(null)
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(devicePixelRatio)
    renderer.setSize(el.clientWidth, el.clientHeight)
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(FOV, el.clientWidth / el.clientHeight, 0.1, 50)
    const globeGeometry = new THREE.WireframeGeometry(new THREE.SphereGeometry(1.25, 18, 12))
    const globeMaterial = new THREE.LineBasicMaterial({ color: 0x6b6b6b, transparent: true, opacity: 0.35 })
    const planeGeometry = new THREE.PlaneGeometry(1, 1)
    const texture = new THREE.TextureLoader().load(src, (tex) => {
      const img = tex.image as HTMLImageElement
      const a = img.width / img.height
      plane.scale.set(a >= 1 ? 1 : a, a >= 1 ? 1 / a : 1, 1)
      render()
    })
    texture.colorSpace = THREE.SRGBColorSpace
    const planeMaterial = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    const plane = new THREE.Mesh(planeGeometry, planeMaterial)
    const coneGeometry = new THREE.ConeGeometry(0.1, 0.22, 4).rotateX(Math.PI / 2)
    const accent = new THREE.MeshBasicMaterial({ color: 0x5ddcff })
    const marker = new THREE.Mesh(coneGeometry, accent)
    const rayGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
    const rayMaterial = new THREE.LineBasicMaterial({ color: 0x5ddcff })
    const ray = new THREE.Line(rayGeometry, rayMaterial)
    scene.add(new THREE.LineSegments(globeGeometry, globeMaterial), plane, marker, ray)
    const render = () => renderer.render(scene, camera)

    draw.current = (h, v, zoom, wide) => {
      camera.fov = wide ? WIDE_FOV : FOV
      camera.position.copy(EYE).multiplyScalar(Math.tan(THREE.MathUtils.degToRad(FOV / 2)) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)))
      camera.lookAt(0, 0, 0)
      camera.updateProjectionMatrix()
      const az = THREE.MathUtils.degToRad(h)
      const el = THREE.MathUtils.degToRad(v)
      const p = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(1.9 - zoom * 0.1)
      marker.position.copy(p)
      marker.lookAt(0, 0, 0)
      rayGeometry.setFromPoints([p, new THREE.Vector3()])
      render()
    }

    return () => {
      draw.current = null
      for (const x of [globeGeometry, globeMaterial, planeGeometry, texture, planeMaterial, coneGeometry, accent, rayGeometry, rayMaterial]) x.dispose()
      renderer.forceContextLoss()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [src])

  useEffect(() => draw.current?.(h, v, zoom, wide), [h, v, zoom, wide, src])

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY }
    onStart()
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current) onDrag(e.clientX - drag.current.x, e.clientY - drag.current.y)
  }
  const up = () => {
    if (!drag.current) return
    drag.current = null
    onEnd()
  }

  return <div ref={host} className="cr-angle-sphere" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
}
