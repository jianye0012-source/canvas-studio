import { lazy, Suspense } from 'react'

import { kindNode } from '../canvas/store'
import { ensureGpu } from '../three/gpu'
import { GpuGate } from '../three/GpuGate'
import { compositionOf } from './canvas'
import { useDirector } from './store'

const Editor = lazy(() => import('./Editor').then((m) => ({ default: m.Editor })))

export function openDirector3d(nodeId: string) {
  const node = kindNode(nodeId, 'director3d')
  if (!node || !ensureGpu('director')) return
  const c = compositionOf(node)
  useDirector.getState().open(nodeId, c)
  // the person a first opening adds comes in selected, as in the original
  if (!node.data.composition) useDirector.getState().select(c.characters.map((e) => e.id))
}

const close = () => useDirector.getState().close()

export function Director3dHost() {
  const nodeId = useDirector((s) => s.nodeId)
  if (!nodeId) return null
  return (
    <GpuGate feature="director" onUnavailable={close}>
      <Suspense fallback={null}><Editor key={nodeId} onClose={close} /></Suspense>
    </GpuGate>
  )
}
