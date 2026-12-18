import { useEffect, useRef, type PointerEvent } from 'react'
import * as THREE from 'three'

import { LIGHT_DIRECTIONS, lightPosition } from '../relight'

interface Props { src: string; direction: string; rim: string; color: string; front: boolean; onKey: (dir: string) => void; onRim: (dir: string) => void }

const R = 1.25
const RAD = Math.PI / 180

interface Angle { az: number; el: number }

const angleOf = (v: THREE.Vector3): Angle => {
  const n = v.clone().normalize()
  return { az: Math.atan2(n.x, n.z) / RAD, el: Math.asin(Math.max(-1, Math.min(1, n.y))) / RAD }
}
const pointOf = ({ az, el }: Angle) => new THREE.Vector3(Math.sin(az * RAD) * Math.cos(el * RAD), Math.sin(el * RAD), Math.cos(az * RAD) * Math.cos(el * RAD))

function nearest(p: THREE.Vector3, dirs: string[]): string {
  return dirs.reduce((best, d) => (p.distanceToSquared(new THREE.Vector3(...lightPosition(d))) < p.distanceToSquared(new THREE.Vector3(...lightPosition(best))) ? d : best))
}

const BACK = LIGHT_DIRECTIONS.filter((d) => lightPosition(d)[2] <= 0.001)

interface Drag { target: 'key' | 'rim'; prev: Angle; at: Angle }

export default function LightSphere({ src, direction, rim, color, front, onKey, onRim }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const draw = useRef<((p: { key: Angle; rim: Angle | null; color: string; front: boolean }) => void) | null>(null)
  const probe = useRef<((x: number, y: number) => { point: THREE.Vector3 | null; key: boolean; rim: boolean; fallback: THREE.Vector3 }) | null>(null)
  const drag = useRef<Drag | null>(null)
  const live = useRef({ key: angleOf(new THREE.Vector3(...lightPosition(direction))), rim: rim ? angleOf(new THREE.Vector3(...lightPosition(rim))) : null as Angle | null })

  useEffect(() => {
    const el = host.current!
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(devicePixelRatio)
    renderer.setSize(el.clientWidth, el.clientHeight)
    el.appendChild(renderer.domElement)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, el.clientWidth / el.clientHeight, 0.1, 50)
    const globeGeometry = new THREE.WireframeGeometry(new THREE.SphereGeometry(R, 16, 8))
    const globeMaterial = new THREE.LineBasicMaterial({ color: 0x8a8a8a, transparent: true, opacity: 0.18 })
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
    const dotGeometry = new THREE.SphereGeometry(0.045, 12, 8)
    const dotMaterial = new THREE.MeshBasicMaterial({ color: 0x9a9a9a })
    const dots = LIGHT_DIRECTIONS.map((dir) => {
      const dot = new THREE.Mesh(dotGeometry, dotMaterial)
      dot.position.set(...lightPosition(dir)).multiplyScalar(R)
      return dot
    })
    const bulbGeometry = new THREE.SphereGeometry(0.1, 16, 12)
    const keyMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff })
    const key = new THREE.Mesh(bulbGeometry, keyMaterial)
    const rimMaterial = new THREE.MeshBasicMaterial({ color: 0x5ddcff })
    const rimBulb = new THREE.Mesh(bulbGeometry, rimMaterial)
    const beamGeometry = new THREE.ConeGeometry(0.42, 1, 24, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2)
    const beamMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false })
    const beam = new THREE.Mesh(beamGeometry, beamMaterial)
    scene.add(new THREE.LineSegments(globeGeometry, globeMaterial), plane, ...dots, key, rimBulb, beam)
    const render = () => renderer.render(scene, camera)
    const ray = new THREE.Raycaster()
    const shell = new THREE.Sphere(new THREE.Vector3(), R)

    draw.current = ({ key: k, rim: r, color, front }) => {
      camera.position.set(...((front ? [0, 0, 5.2] : [2.6, 1.4, 4]) as [number, number, number]))
      camera.lookAt(0, 0, 0)
      const p = pointOf(k).multiplyScalar(R)
      key.position.copy(p)
      keyMaterial.color.set(color)
      beamMaterial.color.set(color)
      beam.position.copy(p)
      beam.lookAt(0, 0, 0)
      beam.scale.set(1, 1, p.length())
      rimBulb.visible = !!r
      if (r) rimBulb.position.copy(pointOf(r).multiplyScalar(R))
      render()
    }
    probe.current = (x, y) => {
      ray.setFromCamera(new THREE.Vector2(x, y), camera)
      const point = ray.ray.intersectSphere(shell, new THREE.Vector3())
      const closest = ray.ray.closestPointToPoint(new THREE.Vector3(), new THREE.Vector3())
      return {
        point,
        key: ray.ray.distanceToPoint(key.position) < 0.16,
        rim: rimBulb.visible && ray.ray.distanceToPoint(rimBulb.position) < 0.16,
        fallback: closest.lengthSq() < 1e-6 ? new THREE.Vector3(0, 0, 1) : closest,
      }
    }

    return () => {
      draw.current = null
      probe.current = null
      for (const x of [globeGeometry, globeMaterial, planeGeometry, texture, planeMaterial, dotGeometry, dotMaterial, bulbGeometry, keyMaterial, rimMaterial, beamGeometry, beamMaterial]) x.dispose()
      renderer.forceContextLoss()
      renderer.dispose()
      el.removeChild(renderer.domElement)
    }
  }, [src])

  useEffect(() => {
    if (drag.current) return
    live.current = { key: angleOf(new THREE.Vector3(...lightPosition(direction))), rim: rim ? angleOf(new THREE.Vector3(...lightPosition(rim))) : null }
    draw.current?.({ ...live.current, color, front })
  }, [direction, rim, color, front, src])

  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return probe.current!(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    const hit = at(e)
    if (!hit.point && !hit.key && !hit.rim) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const target = !hit.key && hit.rim ? 'rim' : 'key'
    drag.current = { target, prev: angleOf(hit.point ?? hit.fallback), at: target === 'rim' ? live.current.rim! : live.current.key }
  }

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d) return
    const hit = at(e)
    const now = angleOf(hit.point ?? hit.fallback)
    let daz = now.az - d.prev.az
    if (daz > 180) daz -= 360
    if (daz < -180) daz += 360
    let next = { az: d.at.az + daz, el: Math.max(-90, Math.min(90, d.at.el + now.el - d.prev.el)) }
    if (d.target === 'rim' && Math.cos(next.az * RAD) > 0) next = { ...next, az: Math.sin(next.az * RAD) >= 0 ? 90 : -90 }
    drag.current = { ...d, prev: now, at: next }
    live.current = d.target === 'rim' ? { ...live.current, rim: next } : { ...live.current, key: next }
    draw.current?.({ ...live.current, color, front })
  }

  const up = () => {
    const d = drag.current
    if (!d) return
    drag.current = null
    const dir = nearest(pointOf(d.at), d.target === 'rim' ? BACK : LIGHT_DIRECTIONS)
    const snapped = angleOf(new THREE.Vector3(...lightPosition(dir)))
    live.current = d.target === 'rim' ? { ...live.current, rim: snapped } : { ...live.current, key: snapped }
    draw.current?.({ ...live.current, color, front })
    if (d.target === 'rim') onRim(dir)
    else onKey(dir)
  }

  return <div ref={host} className="cr-light-sphere" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
}
