import { useStoreApi } from '@xyflow/react'
import { useEffect } from 'react'
import { create } from 'zustand'

import { zoomStep } from '../thumbs'

export const useZoomStep = create<{ step: number }>(() => ({ step: 1 }))

const SETTLE_MS = 500

export function useZoomStepSync() {
  const store = useStoreApi()
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const publish = () => {
      const { transform, domNode } = store.getState()
      // canvas-space chrome (the job ring) divides by the zoom to stay one size on screen
      domNode?.style.setProperty('--cr-unzoom', String(Math.min(8, Math.max(0.5, 1 / transform[2]))))
      const step = zoomStep(transform[2])
      if (step !== useZoomStep.getState().step) useZoomStep.setState({ step })
    }
    publish()
    const stop = store.subscribe((s, prev) => {
      if (s.transform[2] === prev.transform[2]) return
      clearTimeout(timer)
      timer = setTimeout(publish, SETTLE_MS)
    })
    return () => { stop(); clearTimeout(timer) }
  }, [store])
}
