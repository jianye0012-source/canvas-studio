import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { IconCopy, IconEye, IconEyeOff, IconTrash } from '../../ui/icons'
import { IconUngroup } from '../../canvas/ui/groupIcons'
import { commit, deleteSelection, duplicateSelection, groupSelection, ungroupSelection } from '../edit'
import { IconLock, IconUnlock } from '../icons'
import type { EntityKind } from '../model'
import { updateEntity } from '../ops'
import { scene } from '../store'

export interface Row { id: string; kind: EntityKind; label: string; icon: ReactNode; visible: boolean; locked: boolean }
export interface TreeMenuState { x: number; y: number; rows: Row[]; canGroup: boolean; ungroupId?: string }

const WIDTH = 144
const HEIGHT = 184

export function setAll(rows: Row[], key: 'visible' | 'locked', value: boolean) {
  let next = scene()
  for (const r of rows) next = updateEntity(next, { kind: r.kind, id: r.id }, { [key]: value })
  commit(next)
}

/** The original's menu for the rows it acts on, at the cursor: an empty object has nothing to show, hide, lock or copy. */
export function TreeMenu({ menu, onClose }: { menu: TreeMenuState; onClose: () => void }) {
  const mask = useRef<HTMLDivElement>(null)
  useEffect(() => mask.current?.focus(), [])
  const own = menu.rows.filter((r) => r.kind !== 'emptyObject')
  const ids = menu.rows.map((r) => r.id)
  const shown = own.length > 0 && own.every((r) => r.visible)
  const locked = own.length > 0 && own.every((r) => r.locked)
  const item = (icon: ReactNode, label: string, run: () => void, disabled = false) => (
    <button className="cr-menu-item" disabled={disabled} onClick={() => { run(); onClose() }}>{icon}<span>{label}</span></button>
  )
  return createPortal(
    <div ref={mask} className="d3-ctx-mask" tabIndex={-1} onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}
      onContextMenu={(e) => { e.preventDefault(); onClose() }} onKeyDown={(e) => { if (e.key !== 'Escape') return; e.stopPropagation(); onClose() }}>
      <div className="cr-popover d3-menu d3-ctx" role="menu" style={{ left: Math.min(menu.x, innerWidth - WIDTH - 8), top: Math.min(menu.y, innerHeight - HEIGHT - 8) }}>
        {menu.ungroupId
          ? item(<IconUngroup size={14} />, t('d3.ungroup'), () => ungroupSelection([menu.ungroupId!]))
          : item(<IconUngroup size={14} />, t('d3.group'), () => groupSelection(menu.rows), !menu.canGroup)}
        {own.length > 0 && item(shown ? <IconEye size={14} /> : <IconEyeOff size={14} />, t('d3.toggleVisible'), () => setAll(own, 'visible', !shown))}
        {own.length > 0 && item(locked ? <IconLock /> : <IconUnlock />, t('d3.toggleLock'), () => setAll(own, 'locked', !locked))}
        {own.length > 0 && item(<IconCopy size={14} />, t('d3.duplicate'), () => duplicateSelection(own.map((r) => r.id)))}
        {item(<IconTrash size={14} />, t('d3.delete'), () => deleteSelection(ids))}
      </div>
    </div>,
    document.body,
  )
}
