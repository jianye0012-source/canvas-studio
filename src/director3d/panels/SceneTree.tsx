import { useState, type MouseEvent, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { IconChevron, IconCube, IconEye, IconEyeOff, IconSearch, IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { connectedPanorama, unlinkPanorama } from '../canvas'
import { deleteSelection, groupSelection, patchEntity, ungroupSelection } from '../edit'
import { IconCameraSmall, IconCylinder, IconEmpty, IconLight, IconLock, IconPersonSmall, IconUnlock } from '../icons'
import { MAIN_CAMERA_ID, type EntityKind, type Group } from '../model'
import { useDirector } from '../store'

interface Row { id: string; kind: EntityKind; label: string; icon: ReactNode; visible: boolean; locked: boolean }

const iconFor = (kind: EntityKind, asset?: string) =>
  kind === 'character' ? <IconPersonSmall />
    : kind === 'camera' ? <IconCameraSmall />
    : kind === 'emptyObject' ? <IconEmpty />
    : asset?.startsWith('light_') ? <IconLight />
    : asset === 'mesh_cylinder' || asset === 'trash_bin' || asset === 'column' ? <IconCylinder />
    : <IconCube size={14} />

export function SceneTree() {
  const { composition: c, selected, select, nodeId } = useDirector()
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<{ anchor: HTMLElement } | null>(null)
  if (!c || !nodeId) return null
  const q = query.trim().toLowerCase()
  const grouped = new Set(c.characterGroups.flatMap((g) => g.members.map((m) => m.id)))
  const rows: Row[] = [
    ...c.props.map((e) => ({ id: e.id, kind: 'prop' as const, label: e.label, icon: iconFor('prop', e.assetId), visible: e.visible, locked: e.locked })),
    ...c.emptyObjects.map((e) => ({ id: e.id, kind: 'emptyObject' as const, label: e.label, icon: iconFor('emptyObject'), visible: e.visible !== false, locked: !!e.locked })),
    ...c.cameras.map((e) => ({ id: e.id, kind: 'camera' as const, label: e.label, icon: iconFor('camera'), visible: e.visible, locked: e.locked })),
    ...c.characters.map((e) => ({ id: e.id, kind: 'character' as const, label: e.label, icon: iconFor('character'), visible: e.visible, locked: e.locked })),
  ]
  const byId = new Map(rows.map((r) => [r.id, r]))
  const match = (r: Row) => !q || r.label.toLowerCase().includes(q)

  const click = (e: MouseEvent, id: string) => {
    if (e.shiftKey || e.ctrlKey || e.metaKey) select(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
    else select([id])
  }
  const context = (e: MouseEvent, id: string) => {
    e.preventDefault()
    if (!selected.includes(id)) select([id])
    setMenu({ anchor: e.currentTarget as HTMLElement })
  }
  const toggle = (r: Row, key: 'visible' | 'locked') => patchEntity({ kind: r.kind, id: r.id }, { [key]: !r[key] })

  const line = (r: Row, depth = 0) => (
    <div key={r.id} className={`d3-tree-row${selected.includes(r.id) ? ' is-on' : ''}${r.visible ? '' : ' is-hidden'}`} style={{ paddingLeft: 12 + depth * 16 }}
      onClick={(e) => click(e, r.id)} onContextMenu={(e) => context(e, r.id)}>
      <span className="d3-tree-icon">{r.icon}</span>
      <span className="d3-tree-label">{r.label}</span>
      <button className={r.visible ? '' : 'is-pinned'} title={t(r.visible ? 'd3.hide' : 'd3.show')} onClick={(e) => { e.stopPropagation(); toggle(r, 'visible') }}>
        {r.visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
      </button>
      <button className={r.locked ? 'is-pinned' : ''} title={t(r.locked ? 'd3.unlock' : 'd3.lock')} onClick={(e) => { e.stopPropagation(); toggle(r, 'locked') }}>
        {r.locked ? <IconLock /> : <IconUnlock />}
      </button>
    </div>
  )
  const group = (g: Group) => {
    const members = g.members.map((m) => byId.get(m.id)).filter((r): r is Row => !!r)
    const shown = members.filter(match)
    if (q && !shown.length && !g.label.toLowerCase().includes(q)) return null
    const open = !closed.has(g.id)
    return (
      <div key={g.id}>
        <div className={`d3-tree-row is-group${selected.includes(g.id) ? ' is-on' : ''}`} onClick={(e) => click(e, g.id)} onContextMenu={(e) => context(e, g.id)}>
          <button
            className={`d3-tree-fold${open ? ' is-open' : ''}`}
            onClick={(e) => { e.stopPropagation(); setClosed((s) => { const n = new Set(s); if (open) n.add(g.id); else n.delete(g.id); return n }) }}
          >
            <IconChevron size={12} />
          </button>
          <span className="d3-tree-label">{g.label}</span>
        </div>
        {open && (q ? shown : members).map((r) => line(r, 1))}
      </div>
    )
  }
  const panorama = connectedPanorama(nodeId)
  const hasGroup = selected.some((id) => c.characterGroups.some((g) => g.id === id))
  const hidden = selected.map((id) => byId.get(id)).some((r) => r && !r.visible)
  const locked = selected.map((id) => byId.get(id)).some((r) => r?.locked)
  const setAll = (key: 'visible' | 'locked', value: boolean) => {
    for (const id of selected) {
      const r = byId.get(id)
      if (r) patchEntity({ kind: r.kind, id }, { [key]: value })
    }
  }
  const act = (fn: () => void) => () => { fn(); setMenu(null) }
  return (
    <div className="d3-tree">
      <label className="d3-search">
        <input placeholder={t('d3.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <IconSearch />
      </label>
      {panorama && (
        <div className="d3-tree-pano">
          <img src={panorama.url} />
          <button onClick={() => unlinkPanorama(nodeId)}>{t('d3.unlinkPanorama')}</button>
        </div>
      )}
      <div className="d3-tree-list">
        {c.characterGroups.map(group)}
        {rows.filter((r) => !grouped.has(r.id) && match(r)).map((r) => line(r))}
        {rows.length <= 1 && !c.characterGroups.length && <div className="d3-empty-hint">{t('d3.emptyScene')}</div>}
      </div>
      <Popover anchor={menu?.anchor ?? null} open={!!menu} onClose={() => setMenu(null)} placement="bottom" className="d3-menu">
        <button className="cr-menu-item" disabled={selected.length < 2} onClick={act(groupSelection)}>{t('d3.group')}<kbd>Ctrl G</kbd></button>
        <button className="cr-menu-item" disabled={!hasGroup} onClick={act(ungroupSelection)}>{t('d3.ungroup')}</button>
        <button className="cr-menu-item" onClick={act(() => setAll('visible', hidden))}>{t(hidden ? 'd3.show' : 'd3.hide')}</button>
        <button className="cr-menu-item" onClick={act(() => setAll('locked', !locked))}>{t(locked ? 'd3.unlock' : 'd3.lock')}</button>
        <button className="cr-menu-item is-danger" disabled={selected.every((id) => id === MAIN_CAMERA_ID)} onClick={act(deleteSelection)}><IconTrash size={14} />{t('d3.delete')}</button>
      </Popover>
    </div>
  )
}
