import { useId } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import { IconCircle } from '../ui/icons'
import { trailKeys } from './keyTrail'
import type { Composition } from './model'
import { attachPath } from './pathBind'
import { pickPathOf } from './picked'
import { useDirector } from './store'
import { IconLine, IconPath, IconPen, IconPencil, IconRect } from './timelineIcons'
import { useTimeline, type DrawTool } from './timelineState'
import { keyable, trackFor } from './trackEdit'

const TOOLS: [DrawTool, () => React.ReactNode][] = [
  ['ring', () => <IconCircle size={16} />],
  ['line', () => <IconLine />],
  ['rectangle', () => <IconRect />],
  ['pencil', () => <IconPencil />],
  ['pen', () => <IconPen />],
]

export const pathBound = (c: Composition, targetId: string) => {
  const ref = trackFor(c.animation, targetId)
  return !!ref && (!!ref.track.motionPathId || trailKeys(ref).length > 0)
}

export function pickTool(composition: Composition, targetId: string, tool: DrawTool, commit: (next: Composition) => void) {
  const { time, set } = useTimeline.getState()
  set({ drawMenu: null })
  if (!keyable(composition, targetId)) return
  if (tool === 'pencil' || tool === 'pen') return set({ drawing: { targetId, tool }, playing: false, picked: null, open: true })
  commit(attachPath(composition, targetId, tool, undefined, t('d3t.mainCamera'), t('d3t.pathNumbered', t(`d3t.draw.${tool}`), 1), time))
  set({ open: true })
  pickPathOf(targetId)
}

export function openDrawMenu(button: HTMLElement) {
  const r = button.getBoundingClientRect()
  useTimeline.getState().set({ drawMenu: { owner: button.dataset.drawOwner!, targetId: button.dataset.drawTarget!, x: r.left - 60, y: r.top } })
}

export function DrawMenu({ targetId, composition, commit }: { targetId: string; composition: Composition; commit: (next: Composition) => void }) {
  const owner = useId()
  const at = useTimeline((s) => (s.drawMenu?.owner === owner ? s.drawMenu : null))
  const close = () => useTimeline.getState().set({ drawMenu: null })
  const following = !!composition.cameras.find((e) => e.id === targetId)?.followTargetId
  const open = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (following) return useDirector.getState().notify(t('d3t.pathFollowBlocked'))
    openDrawMenu(e.currentTarget)
  }
  return (
    <>
      <button className={`d3t-draw${pathBound(composition, targetId) ? ' is-bound' : ''}`} title={following ? t('d3t.pathFollowBlocked') : undefined} onClick={open}
        data-draw-owner={owner} data-draw-target={targetId}>
        <IconPath /> {t('d3t.drawPath')}
      </button>
      {/* on the page itself: inside the timeline dock the menu was cut off at the dock's top edge */}
      {at && createPortal(
        <div className="d3t-menu-mask" onPointerDown={close} onClick={(e) => e.stopPropagation()}>
          <div className="d3t-menu is-up" style={{ left: at.x, top: at.y }} onPointerDown={(e) => e.stopPropagation()}>
            {TOOLS.map(([tool, icon]) => (
              <button key={tool} data-guide={tool === 'ring' ? 'ring' : undefined} onClick={() => pickTool(composition, targetId, tool, commit)}>{icon()}{t(`d3t.draw.${tool}`)}</button>
            ))}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
