import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as THREE from 'three'

import { t } from '../../../platform/i18n'
import { canvasBlob } from '../../../platform/media'
import type { ReelNode } from '../../../canvas/store'
import { IconClose } from '../../../ui/icons'
import { keyMove } from './panoramaKeys'
import { placeShots, ringYaws } from './panoramaShots'
import { createRenderer } from '../../../three/renderer'
import '../../../styles/d3import.css'

const FOV = 60
const MIN_FOV = 28
const MAX_FOV = 95
const FRONT = 180
const GIZMO = 62
const AXES: [string, string, THREE.Vector3][] = [['X', '#f87171', new THREE.Vector3(1.45, 0, 0)], ['Y', '#4ade80', new THREE.Vector3(0, 1.45, 0)], ['Z', '#60a5fa', new THREE.Vector3(0, 0, 1.45)]]

interface View { yaw: number; pitch: number; fov: number }

async function fetchProgress(url: string, progress: (p: number) => void): Promise<string> {
  const res = await fetch(url)
  const total = Number(res.headers.get('content-length')) || 0
  const reader = res.body!.getReader()
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let loaded = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value)
    loaded += value.length
    if (total) progress(loaded / total)
  }
  return URL.createObjectURL(new Blob(chunks))
}

function axisLabel(text: string, color: string): THREE.Sprite {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  g.fillStyle = color
  g.font = 'bold 44px sans-serif'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  g.fillText(text, 32, 34)
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }))
  sprite.scale.setScalar(0.6)
  return sprite
}

export function PanoramaViewer({ node, src, onClose }: { node: ReelNode; src: string; onClose: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const gizmoHost = useRef<HTMLDivElement>(null)
  const view = useRef<View>({ yaw: FRONT, pitch: 0, fov: FOV })
  const shoot = useRef<(v: View) => Promise<Blob>>(null)
  const redraw = useRef<() => void>(null)
  const [hud, setHud] = useState<View>(view.current)
  const [loading, setLoading] = useState<number | null>(0)
  const [grid, setGrid] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const el = host.current!
    const renderer = createRenderer({ alpha: false, preserveDrawingBuffer: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    el.appendChild(renderer.domElement)
    const gizmo = createRenderer({ alpha: true })
    gizmo.setPixelRatio(Math.min(devicePixelRatio, 2))
    gizmo.setSize(GIZMO, GIZMO)
    gizmoHost.current!.appendChild(gizmo.domElement)
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 2000)
    const geometry = new THREE.SphereGeometry(500, 64, 32)
    geometry.scale(-1, 1, 1)
    const material = new THREE.MeshBasicMaterial()
    scene.add(new THREE.Mesh(geometry, material))
    const axes = new THREE.Scene()
    axes.add(new THREE.AxesHelper(1.15), ...AXES.map(([name, color, at]) => { const s = axisLabel(name, color); s.position.copy(at); return s }))
    const axesCamera = new THREE.PerspectiveCamera(40, 1, 0.1, 10)
    let alive = true
    let blobUrl = ''
    fetchProgress(src, setLoading).then((url) => {
      blobUrl = url
      new THREE.TextureLoader().load(url, (texture) => {
        if (!alive) return texture.dispose()
        texture.colorSpace = THREE.SRGBColorSpace
        texture.anisotropy = 4
        material.map = texture
        material.needsUpdate = true
        setLoading(null)
        draw()
      })
    }, () => setLoading(null))

    const aim = (v: View) => {
      camera.fov = v.fov
      const phi = THREE.MathUtils.degToRad(90 - v.pitch)
      const theta = THREE.MathUtils.degToRad(v.yaw)
      camera.lookAt(Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta))
      camera.updateProjectionMatrix()
    }
    const draw = () => {
      const { clientWidth: w, clientHeight: h } = el
      renderer.setSize(w, h)
      camera.aspect = w / h
      aim(view.current)
      renderer.render(scene, camera)
      axesCamera.position.set(0, 0, 4).applyQuaternion(camera.quaternion)
      axesCamera.quaternion.copy(camera.quaternion)
      gizmo.render(axes, axesCamera)
      setHud({ ...view.current })
    }
    redraw.current = draw
    shoot.current = async (v) => {
      aim(v)
      renderer.render(scene, camera)
      const blob = await canvasBlob(renderer.domElement)
      draw()
      return blob
    }

    let drag: { x: number; y: number; yaw: number; pitch: number } | null = null
    const down = (e: PointerEvent) => { drag = { x: e.clientX, y: e.clientY, yaw: view.current.yaw, pitch: view.current.pitch }; renderer.domElement.setPointerCapture(e.pointerId) }
    const move = (e: PointerEvent) => {
      if (!drag) return
      const k = view.current.fov / el.clientHeight
      view.current.yaw = drag.yaw - (e.clientX - drag.x) * k
      view.current.pitch = THREE.MathUtils.clamp(drag.pitch + (e.clientY - drag.y) * k, -89, 89)
      draw()
    }
    const up = () => { drag = null }
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 800 : 1)
      view.current.fov = THREE.MathUtils.clamp(view.current.fov + px * (e.ctrlKey || e.metaKey ? 0.36 : 0.045), MIN_FOV, MAX_FOV)
      draw()
    }
    const canvas = renderer.domElement
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('wheel', wheel, { passive: false })
    const resize = new ResizeObserver(draw)
    resize.observe(el)
    return () => {
      alive = false
      resize.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('wheel', wheel)
      if (blobUrl) URL.revokeObjectURL(blobUrl)
      geometry.dispose()
      material.map?.dispose()
      material.dispose()
      renderer.forceContextLoss()
      renderer.dispose()
      gizmo.forceContextLoss()
      gizmo.dispose()
      canvas.remove()
      gizmo.domElement.remove()
    }
  }, [src])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') return onClose()
      if (e.ctrlKey || e.metaKey || e.altKey || /INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return
      if (e.key.toLowerCase() === 'r') {
        view.current = { yaw: FRONT, pitch: 0, fov: FOV }
        return redraw.current?.()
      }
      const next = keyMove(view.current, e.key, e.shiftKey, MIN_FOV, MAX_FOV)
      if (!next) return
      e.preventDefault()
      e.stopPropagation()
      view.current = next
      redraw.current?.()
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [onClose])

  const capture = async (views: View[]) => {
    if (!shoot.current) return
    setBusy(true)
    try {
      const shots: Blob[] = []
      for (const v of views) shots.push(await shoot.current(v))
      const { clientWidth: w, clientHeight: h } = host.current!
      await placeShots(node, shots, w / h)
    } finally {
      setBusy(false)
    }
  }
  const ring = (n: number) => {
    const fov = THREE.MathUtils.clamp(view.current.fov, MIN_FOV, MAX_FOV)
    return ringYaws(FRONT, n).map((yaw) => ({ yaw, pitch: 0, fov }))
  }
  const reset = () => {
    view.current = { yaw: FRONT, pitch: 0, fov: FOV }
    redraw.current?.()
  }
  const yaw = Math.round((((FRONT - hud.yaw) % 360) + 360) % 360)

  return createPortal(
    <div className="cr-dialog-mask cr-pano">
      <div className="cr-pv-stage">
        <div ref={host} className="cr-pano-stage" />
        {loading !== null && (
          <div className="cr-pv-loading" style={{ backgroundImage: `url("${src}")` }}>
            <span>{t('pv.loading', Math.round(loading * 100))}</span>
          </div>
        )}
        {grid && <div className="cr-pv-grid"><i /><i /><i /><i /></div>}
        <div className="cr-pv-hud">
          <div ref={gizmoHost} className="cr-pv-gizmo" />
          <span>{t('pv.angles', yaw, Math.round(hud.pitch))}</span>
          <span>{t('pv.zoom', Math.round(hud.fov), (FOV / hud.fov).toFixed(2))}</span>
        </div>
      </div>
      <div className="cr-mask-bar">
        <span className="cr-mask-hint">{t('pano.hint')}</span>
        <span className="cr-gen-fill" />
        {busy && <span className="cr-spinner cr-spinner-sm" />}
        <button className="cr-chip" disabled={busy} onClick={() => void capture([{ ...view.current }])}>{t('pano.capture')}</button>
        <button className="cr-chip" disabled={busy} onClick={() => void capture(ring(4))}>{t('pano.capture4')}</button>
        <button className="cr-chip" disabled={busy} onClick={() => void capture(ring(12))}>{t('pano.capture12')}</button>
        <button className="cr-chip" onClick={reset}>{t('pv.reset')}</button>
        <button className={`cr-chip${grid ? ' is-active' : ''}`} onClick={() => setGrid(!grid)}>{t('pv.grid')}</button>
        <button className="cr-lightbox-close cr-mask-close" title={t('pv.exit')} onClick={onClose}><IconClose size={20} /></button>
      </div>
    </div>,
    document.body,
  )
}
