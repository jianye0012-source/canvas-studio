import { useState, type MouseEvent, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { IconChevron, IconCube, IconEye, IconEyeOff, IconSearch } from '../../ui/icons'
import { panoramaOf, patchEntity, removePanorama } from '../edit'
import { IconCameraSmall, IconCone, IconCylinder, IconEmpty, IconGroup, IconLight, IconLock, IconPersonSmall, IconSphere, IconTorus, IconUnlock } from '../icons'
import type { EntityKind, Group } from '../model'
import { expandGroups } from '../selection'
import { useDirector } from '../store'
import { TreeLabel } from './TreeLabel'
import { setAll, TreeMenu, type Row, type TreeMenuState } from './TreeMenu'

const SHAPES: Record<string, ReactNode> = { mesh_sphere: <IconSphere />, mesh_cylinder: <IconCylinder />, mesh_torus: <IconTorus />, mesh_cone: <IconCone /> }

/** The original's row icons: a person, a camera, a target for an empty object, a shape for each geometry and a cube for any other prop. */
const iconFor = (kind: EntityKind, asset = '') =>
  kind === 'character' ? <IconPersonSmall />
    : kind === 'camera' ? <IconCameraSmall />
    : kind === 'emptyObject' ? <IconEmpty />
    : asset.startsWith('light_') ? <IconLight />
    : SHAPES[asset] ?? <IconCube size={14} />

export function SceneTree() {
  const { composition: c, selected, select, nodeId } = useDirector()
  const [query, setQuery] = useState('')
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [menu, setMenu] = useState<TreeMenuState | null>(null)
  if (!c || !nodeId) return null
  const q = query.trim().toLowerCase()
  const grouped = new Set(c.characterGroups.flatMap((g) => g.members.map((m) => m.id)))
  const rows: Row[] = [
    ...c.props.map((e) => ({ id: e.id, kind: 'prop' as const, label: e.label, icon: iconFor('prop', e.assetId), visible: e.visible, locked: e.locked })),
    ...c.cameras.map((e) => ({ id: e.id, kind: 'camera' as const, label: e.label, icon: iconFor('camera'), visible: e.visible, locked: e.locked })),
    ...c.emptyObjects.map((e) => ({ id: e.id, kind: 'emptyObject' as const, label: e.label, icon: iconFor('emptyObject'), visible: e.visible !== false, locked: !!e.locked })),
    ...c.characters.map((e) => ({ id: e.id, kind: 'character' as const, label: e.label, icon: iconFor('character'), visible: e.visible, locked: e.locked })),
  ]
  const byId = new Map(rows.map((r) => [r.id, r]))
  const match = (r: Row) => !q || r.label.toLowerCase().includes(q)

  const click = (e: MouseEvent, id: string) => {
    if (e.shiftKey || e.ctrlKey || e.metaKey) select(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
    else select([id])
  }
  // as in the original: a right click on a selected row among several acts on all of them; on an unselected row it acts on the selection and
  // that row, leaving the selection alone; otherwise it selects the row and acts on it
  const context = (e: MouseEvent, r: Row) => {
    e.preventDefault()
    const chosen = expandGroups(c, selected).map((id) => byId.get(id)).filter((x): x is Row => !!x)
    const has = chosen.some((x) => x.id === r.id)
    const acted = chosen.length > 1 && has ? chosen : chosen.length && !has ? [...chosen, r] : [r]
    if (acted.length === 1) select([r.id])
    const holder = c.characterGroups.find((g) => acted.every((x) => g.members.some((m) => m.id === x.id)))
    setMenu({ x: e.clientX, y: e.clientY, rows: acted, canGroup: !holder && acted.length > 1, ungroupId: holder?.id })
  }
  const groupContext = (e: MouseEvent, g: Group, members: Row[]) => {
    e.preventDefault()
    select([g.id])
    setMenu({ x: e.clientX, y: e.clientY, rows: members, canGroup: false, ungroupId: g.id })
  }
  const switches = (list: Row[], pinned: boolean) => {
    const visible = list.every((r) => r.visible)
    const locked = list.length > 0 && list.every((r) => r.locked)
    return (
      <>
        <button className={visible ? '' : 'is-pinned'} title={t(visible ? 'd3.hide' : 'd3.show')} onClick={(e) => { e.stopPropagation(); setAll(list, 'visible', !visible) }}>
          {visible ? <IconEye size={14} /> : <IconEyeOff size={14} />}
        </button>
        <button className={locked && pinned ? 'is-pinned' : ''} title={t(locked ? 'd3.unlock' : 'd3.lock')} onClick={(e) => { e.stopPropagation(); setAll(list, 'locked', !locked) }}>
          {locked ? <IconLock /> : <IconUnlock />}
        </button>
      </>
    )
  }

  const line = (r: Row, depth = 0) => (
    <div key={r.id} className={`d3-tree-row${selected.includes(r.id) ? ' is-on' : ''}${r.visible ? '' : ' is-hidden'}`} style={{ paddingLeft: 12 + depth * 16 }}
      onClick={(e) => click(e, r.id)} onContextMenu={(e) => context(e, r)}>
      <span className="d3-tree-icon">{r.icon}</span>
      <TreeLabel text={r.label} onRename={(label) => patchEntity({ kind: r.kind, id: r.id }, { label })} />
      {r.kind !== 'emptyObject' && switches([r], true)}
    </div>
  )
  const group = (g: Group) => {
    const members = g.members.map((m) => byId.get(m.id)).filter((r): r is Row => !!r)
    const shown = members.filter(match)
    if (q && !shown.length && !g.label.toLowerCase().includes(q)) return null
    const open = !!q || !closed.has(g.id)
    return (
      <div key={g.id}>
        <div className={`d3-tree-row is-group${selected.includes(g.id) ? ' is-on' : ''}`} onClick={(e) => click(e, g.id)} onContextMenu={(e) => groupContext(e, g, members)}>
          <button
            className={`d3-tree-fold${open ? ' is-open' : ''}`}
            onClick={(e) => { e.stopPropagation(); setClosed((s) => { const n = new Set(s); if (open) n.add(g.id); else n.delete(g.id); return n }) }}
          >
            <IconChevron size={12} />
          </button>
          <span className="d3-tree-icon"><IconGroup /></span>
          <TreeLabel text={g.label} onRename={(label) => patchEntity({ kind: 'group', id: g.id }, { label })} />
          {switches(members.filter((r) => r.kind !== 'emptyObject'), false)}
        </div>
        {open && (q ? shown : members).map((r) => line(r, 1))}
      </div>
    )
  }
  const panorama = panoramaOf(c, nodeId)
  const groupRows = c.characterGroups.map(group).filter(Boolean)
  const loose = rows.filter((r) => !grouped.has(r.id) && match(r))
  return (
    <div className="d3-tree">
      <label className="d3-search">
        <input placeholder={t('d3.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <IconSearch />
      </label>
      {panorama && (
        <div className="d3-tree-pano">
          <img src={panorama} />
          <button onClick={() => removePanorama(nodeId)}>{t('d3.unlinkPanorama')}</button>
        </div>
      )}
      <div className="d3-tree-list">
        {groupRows}
        {loose.map((r) => line(r))}
        {rows.length <= 1 && !c.characterGroups.length && <div className="d3-empty-hint">{t('d3.emptyScene')}</div>}
        {q && !groupRows.length && !loose.length &&<div className="d3-empty-hint">{t('d3.noSearchResults')}</div>}
      </div>
      {menu && <TreeMenu menu={menu} onClose={() => setMenu(null)} />}
    </div>
  )
}
