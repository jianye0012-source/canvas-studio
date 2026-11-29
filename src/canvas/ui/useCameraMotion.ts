import { useStoreApi } from '@xyflow/react'
import { useEffect } from 'react'

import { cameraLod, placeholderLod } from '../cull'

const SETTLE_MS = 160

const toTransform = ([x, y, zoom]: readonly [number, number, number]) => `translate(${x}px,${y}px) scale(${zoom})`
const frames = (t: string) => [{ transform: t }, { transform: t }]

export function useCameraMotion() {
  const store = useStoreApi()
  useEffect(() => {
    let root: HTMLElement | null = null
    let anim: Animation | null = null
    let timer: ReturnType<typeof setTimeout> | undefined
    let far = false
    let flat = false
    const attach = () => {
      if (root) return true
      const dom = store.getState().domNode
      const viewport = dom?.querySelector<HTMLElement>('.react-flow__viewport')
      if (!dom || !viewport) return false
      root = dom
      if (typeof viewport.animate === 'function') {
        anim = viewport.animate(frames(toTransform(store.getState().transform)), { duration: 1, fill: 'forwards' })
        anim.pause()
      }
      return true
    }
    const lod = () => {
      const { transform, nodes } = store.getState()
      const next = cameraLod(transform[2], nodes.length, far)
      const plain = placeholderLod(transform[2], nodes.length, flat)
      if (plain !== flat) {
        flat = plain
        root!.toggleAttribute('data-lod-placeholder', flat)
      }
      if (next === far) return
      far = next
      root!.toggleAttribute('data-lod-far', far)
    }
    if (attach()) lod()
    const stop = store.subscribe((s, prev) => {
      if (!attach()) return
      if (s.nodes.length !== prev.nodes.length) lod()
      if (s.transform === prev.transform) return
      ;(anim?.effect as KeyframeEffect | null)?.setKeyframes(frames(toTransform(s.transform)))
      if (!root!.hasAttribute('data-moving')) root!.setAttribute('data-moving', '')
      clearTimeout(timer)
      timer = setTimeout(() => root?.removeAttribute('data-moving'), SETTLE_MS)
      if (s.transform[2] !== prev.transform[2]) lod()
    })
    return () => {
      stop()
      clearTimeout(timer)
      anim?.cancel()
      root?.removeAttribute('data-moving')
      root?.removeAttribute('data-lod-far')
      root?.removeAttribute('data-lod-placeholder')
    }
  }, [store])
}
