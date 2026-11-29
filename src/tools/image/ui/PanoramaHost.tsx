import { lazy, Suspense } from 'react'
import { create } from 'zustand'

import type { ReelNode } from '../../../canvas/store'
import { ensureGpu } from '../../../three/gpu'
import { GpuGate } from '../../../three/GpuGate'

const PanoramaViewer = lazy(() => import('./PanoramaViewer').then((m) => ({ default: m.PanoramaViewer })))

export const usePano = create<{ node: ReelNode | null; src: string }>(() => ({ node: null, src: '' }))

const close = () => usePano.setState({ node: null, src: '' })

export function PanoramaHost() {
  const { node, src } = usePano()
  if (!node) return null
  return (
    <Suspense fallback={null}>
      <GpuGate feature="panorama" onUnavailable={() => { close(); ensureGpu('panorama') }}>
        <PanoramaViewer node={node} src={src} onClose={close} />
      </GpuGate>
    </Suspense>
  )
}
