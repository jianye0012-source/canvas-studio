import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import '../styles/common.css'

const SELECTOR = '.cr-tool, .cr-ctl, .cr-drawer-icon'
const DELAY = 300

export function Tooltips() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null)
  useEffect(() => {
    let timer = 0
    const hide = () => { clearTimeout(timer); setTip(null) }
    const over = (e: PointerEvent) => {
      const el = (e.target as Element).closest<HTMLElement>(SELECTOR)
      if (!el || el.contains(e.relatedTarget as Node)) return
      if (el.title) {
        if (!el.hasAttribute('aria-label') || el.dataset.tip !== undefined) el.setAttribute('aria-label', el.title)
        el.dataset.tip = el.title
        el.removeAttribute('title')
      }
      const text = el.dataset.tip
      if (!text) return
      clearTimeout(timer)
      timer = window.setTimeout(() => {
        const r = el.getBoundingClientRect()
        setTip({ text, x: r.left + r.width / 2, y: r.top })
      }, DELAY)
    }
    const out = (e: PointerEvent) => {
      const el = (e.target as Element).closest(SELECTOR)
      if (el && !el.contains(e.relatedTarget as Node)) hide()
    }
    document.addEventListener('pointerover', over)
    document.addEventListener('pointerout', out)
    document.addEventListener('pointerdown', hide, true)
    return () => {
      hide()
      document.removeEventListener('pointerover', over)
      document.removeEventListener('pointerout', out)
      document.removeEventListener('pointerdown', hide, true)
    }
  }, [])
  return tip && createPortal(<div className="cr-tip" role="tooltip" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>, document.body)
}
