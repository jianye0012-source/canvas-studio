import { useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import { IconCircle } from '../ui/icons'
import type { Composition } from './model'
import { IconLine, IconPath, IconPen, IconPencil, IconRect } from './timelineIcons'
import { useTimeline, type DrawTool } from './timelineState'
import { attachPath } from './trackEdit'

const TOOLS: [DrawTool, () => React.ReactNode][] = [
  ['ring', () => <IconCircle size={16} />],
  ['line', () => <IconLine />],
  ['rectangle', () => <IconRect />],
  ['pencil', () => <IconPencil />],
  ['pen', () => <IconPen />],
]

export function DrawMenu({ targetId, composition, commit }: { targetId: string; composition: Composition; commit: (next: Composition) => void }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const pick = (tool: DrawTool) => {
    setAt(null)
    if (tool === 'pencil' || tool === 'pen') useTimeline.getState().set({ drawing: { targetId, tool } })
    else commit(attachPath(composition, targetId, tool, undefined, t('d3t.mainCamera'), t(`d3t.draw.${tool}`)))
  }
  return (
    <>
      <button className="d3t-draw" onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); setAt({ x: r.left - 60, y: r.top }) }}>
        <IconPath /> {t('d3t.drawPath')}
      </button>
      {/* on the page itself: inside the timeline dock the menu was cut off at the dock's top edge */}
      {at && createPortal(
        <div className="d3t-menu-mask" onPointerDown={() => setAt(null)} onClick={(e) => e.stopPropagation()}>
          <div className="d3t-menu is-up" style={{ left: at.x, top: at.y }} onPointerDown={(e) => e.stopPropagation()}>
            {TOOLS.map(([tool, icon]) => (
              <button key={tool} onClick={() => pick(tool)}>{icon()}{t(`d3t.draw.${tool}`)}</button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
