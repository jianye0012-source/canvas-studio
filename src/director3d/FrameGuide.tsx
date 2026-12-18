import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { IconGrid } from '../ui/icons'
import { useDirector } from './store'
import { useTimeline } from './timelineState'

export function FrameGuide() {
  const box = useRef<HTMLDivElement>(null)
  const [, setSize] = useState('')
  const [thirds, setThirds] = useState(false)
  const engine = useDirector((s) => s.engine)
  useDirector((s) => s.view)
  useTimeline((s) => s.playing)
  useDirector((s) => s.composition?.aspectRatio)
  useEffect(() => {
    const el = box.current!
    const observer = new ResizeObserver(() => setSize(`${el.clientWidth}x${el.clientHeight}`))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  const r = engine?.guideRect()
  const at = r && { left: r.x, top: r.y, width: r.width, height: r.height }
  const hole = at && { position: `0 0, ${at.left}px ${at.top}px`, size: `100% 100%, ${at.width}px ${at.height}px` }
  return (
    <div ref={box} className="d3-guide">
      {hole && (
        <div className="d3-guide-mask" style={{ WebkitMaskPosition: hole.position, WebkitMaskSize: hole.size, maskPosition: hole.position, maskSize: hole.size }} />
      )}
      {at && <div className="d3-guide-frame" style={at} />}
      {at && thirds && <div className="d3-guide-thirds" style={at}><i /><i /><i /><i /></div>}
      {at && (
        <button
          className={`d3-guide-toggle${thirds ? ' is-on' : ''}`}
          style={{ left: at.left + at.width - 40, top: at.top + 8 }}
          title={t('d3.thirds')}
          aria-pressed={thirds}
          onClick={() => setThirds(!thirds)}
        >
          <IconGrid size={16} />
        </button>
      )}
    </div>
  )
}
