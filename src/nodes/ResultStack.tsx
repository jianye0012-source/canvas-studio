import { NodeToolbar, Position } from '@xyflow/react'
import { useEffect, useRef, useState } from 'react'

import { useReel, type NodeOf } from '../canvas/store'
import { isViewUrl, previewUrl } from '../canvas/thumbs'
import { download } from '../platform/download'
import { t } from '../platform/i18n'
import { useUi } from '../canvas/ui/uiState'
import { IconDownload } from '../ui/icons'
import '../styles/canvas.css'

const CELL_PX = 220

export function ResultStack({ node }: { node: NodeOf<'image' | 'video'> }) {
  const patch = useReel((s) => s.patch)
  const [open, setOpen] = useState(false)
  const { outputs, current } = node.data
  const count = outputs.length
  const busy = !!node.data.job
  const was = useRef({ busy, count })
  const panel = useRef<HTMLDivElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (was.current.busy && !busy && count > 1 && count !== was.current.count) setOpen(true)
    was.current = { busy, count }
  }, [busy, count])
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => {
      const at = e.target as Node
      if (!panel.current?.contains(at) && !toggle.current?.contains(at)) setOpen(false)
    }
    document.addEventListener('pointerdown', away, true)
    return () => document.removeEventListener('pointerdown', away, true)
  }, [open])

  if (count < 2) return null
  const film = node.type === 'video'
  return (
    <>
      <button ref={toggle} className={`cr-stack-count nodrag${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}>{t(film ? 'node.videoCount' : 'node.imageCount', count)}</button>
      {open && (
        <NodeToolbar position={Position.Right} offset={28} isVisible className="nodrag nopan nowheel">
          <div ref={panel} className="cr-stack">
            {outputs.map((src, i) => (
              <figure key={src} className={i === current ? 'is-primary' : ''}>
                {film
                  ? <video src={src} muted loop playsInline preload="metadata" onMouseEnter={(e) => { if (useUi.getState().hoverPlay) void e.currentTarget.play().catch(() => {}) }} onMouseLeave={(e) => e.currentTarget.pause()} />
                  : <img src={isViewUrl(src) ? previewUrl(src, CELL_PX, 1, devicePixelRatio) : src} draggable={false} />}
                <figcaption>
                  <button title={t('tools.download')} onClick={() => download(src)}><IconDownload size={14} /></button>
                  {i === current
                    ? <button onClick={() => setOpen(false)}>{t('node.collapse')}</button>
                    : <button onClick={() => patch(node.id, { current: i })}>{t(film ? 'node.setPrimaryVideo' : 'node.setPrimaryImage')}</button>}
                </figcaption>
              </figure>
            ))}
          </div>
        </NodeToolbar>
      )}
    </>
  )
}
