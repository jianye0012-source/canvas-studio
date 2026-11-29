import { Component, useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import { GpuUnavailableError, probeGpu, useGpuNotice, type GpuFeature, type GpuState } from './gpu'
import '../styles/director3d.css'

function Fallback({ feature }: { feature: GpuFeature }) {
  return (
    <div className="cr-gpu-fallback" role="status" data-gpu-feature={feature}>
      <b>{t('gpu.title')}</b>
      <p>{t('gpu.desc')}</p>
    </div>
  )
}

class Boundary extends Component<{ onLost: () => void; children: ReactNode }, { lost: boolean }> {
  state = { lost: false }
  static getDerivedStateFromError(e: unknown) {
    if (e instanceof GpuUnavailableError) return { lost: true }
    throw e
  }
  componentDidCatch() { this.props.onLost() }
  render() { return this.state.lost ? null : this.props.children }
}

export function GpuGate({ feature, onUnavailable, children }: { feature: GpuFeature; onUnavailable?: () => void; children: ReactNode }) {
  const [state, setState] = useState<GpuState | null>(null)
  useEffect(() => {
    const s = probeGpu()
    setState(s)
    if (s !== 'available') onUnavailable?.()
  }, [])
  if (!state) return null
  if (state !== 'available') return <Fallback feature={feature} />
  return <Boundary onLost={() => { setState('unavailable'); onUnavailable?.() }}>{children}</Boundary>
}

export function GpuNotice() {
  const feature = useGpuNotice((s) => s.feature)
  if (!feature) return null
  const close = () => useGpuNotice.setState({ feature: null })
  return createPortal(
    <div className="cr-gpu-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) close() }}>
      <div className="cr-gpu-dialog" role="alertdialog" data-gpu-feature={feature}>
        <b>{t('gpu.title')}</b>
        <p>{t('gpu.desc')}</p>
        <button className="cr-gpu-ok" autoFocus onClick={close}>{t('gpu.ok')}</button>
      </div>
    </div>,
    document.body,
  )
}
