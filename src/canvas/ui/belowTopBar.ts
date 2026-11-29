import { useEffect, useState } from 'react'

const GAP = 8

/**
 * Keeps a node toolbar below the canvas top bar (name, save state, view switch): when the node sits near the top of the view,
 * the toolbar is moved down just under the bar's row, so it neither covers the bar nor leaves the window. Put the returned ref on a hidden marker that is a direct child of the toolbar.
 */
export function useBelowTopBar() {
  const [marker, setMarker] = useState<HTMLElement | null>(null)
  useEffect(() => {
    const host = marker?.parentElement
    if (!host) return
    let frame = 0
    let shift = 0
    const step = () => {
      frame = requestAnimationFrame(step)
      const bar = document.querySelector('.cr-topbar-wrap')?.getBoundingClientRect()
      const r = host.getBoundingClientRect()
      const over = !!bar && bar.height > 0
      const next = over ? Math.max(0, Math.round(bar.bottom + GAP - (r.top - shift))) : 0
      if (next === shift) return
      shift = next
      host.style.translate = next ? `0 ${next}px` : ''
    }
    step()
    return () => {
      cancelAnimationFrame(frame)
      host.style.translate = ''
    }
  }, [marker])
  return setMarker
}
