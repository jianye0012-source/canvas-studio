import { useState } from 'react'

import { useReel, type ReelNode } from '../../canvas/store'
import { markUsed } from '../../generation/materials'
import { MaterialLibrary } from '../../generation/ui/MaterialLibrary'
import { t } from '../../platform/i18n'
import { IconLink } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { categoriesFor, hasCategory, type Category } from '../direction'
import { categoryLabel, valueLabel } from '../labels'
import { CameraPicker } from './CameraPicker'
import { PaletteStrip } from './diagrams'
import { CATEGORY_ICONS } from './frame'
import { CompositionPicker, RhythmPicker } from './FramingPickers'
import { ownerOf, patchOwn, sourceName, wiredKey, type Owner } from './owner'
import { PalettePicker } from './PalettePicker'
import { StylePicker } from './StylePicker'
import '../../styles/direction.css'

function Picker({ owner, category, onClose, onLibrary }: { owner: Owner; category: Category; onClose: () => void; onLibrary: () => void }) {
  if (category === 'style') return <StylePicker owner={owner} onClose={onClose} onLibrary={onLibrary} />
  if (category === 'palette') return <PalettePicker owner={owner} onClose={onClose} />
  if (category === 'composition') return <CompositionPicker owner={owner} onClose={onClose} />
  if (category === 'camera') return <CameraPicker owner={owner} onClose={onClose} />
  return <RhythmPicker owner={owner} onClose={onClose} />
}

function Chip({ owner, category, open, onOpen }: { owner: Owner; category: Category; open: boolean; onOpen: (el: HTMLButtonElement) => void }) {
  const Icon = CATEGORY_ICONS[category]
  const d = owner.merged.direction
  const set = hasCategory(d, category)
  const from = owner.merged.from[category]
  const value = valueLabel(d, category)
  const title = [categoryLabel(category), value, from && t('dir.from', sourceName(from))].filter(Boolean).join(' · ')
  return (
    <button
      className={`cr-dir-chip${set ? ' is-set' : ''}${from ? ' is-wired' : ''}${open ? ' is-open' : ''}`}
      aria-haspopup="dialog"
      aria-expanded={open}
      title={title}
      onClick={(e) => onOpen(e.currentTarget)}
    >
      <Icon size={14} />
      <span className="cr-dir-chip-text">
        <small>{categoryLabel(category)}</small>
        <span>{set ? value : t('dir.auto')}</span>
      </span>
      {category === 'palette' && d.palette && <PaletteStrip colors={d.palette.colors} size="sm" />}
      {from && <IconLink size={12} />}
    </button>
  )
}

export function DirectionRow({ node, compact }: { node: ReelNode; compact?: boolean }) {
  useReel(() => (node.type === 'style' ? '' : wiredKey(node.id)))
  const [open, setOpen] = useState<{ category: Category; anchor: HTMLButtonElement } | null>(null)
  const [library, setLibrary] = useState(false)
  const owner = ownerOf(node)
  if (!owner) return null
  const close = () => setOpen(null)
  return (
    <div className={`cr-dir-row${compact ? ' is-compact' : ''} nodrag`} role="toolbar" aria-label={t('dir.title')}>
      {categoriesFor(owner.kind === 'style' ? undefined : owner.kind).map((c) => (
        <Chip key={c} owner={owner} category={c} open={open?.category === c} onOpen={(anchor) => setOpen(open?.category === c ? null : { category: c, anchor })} />
      ))}
      <Popover anchor={open?.anchor ?? null} open={!!open} onClose={close} className="cr-dir-pop">
        {open && <Picker owner={owner} category={open.category} onClose={close} onLibrary={() => { close(); setLibrary(true) }} />}
      </Popover>
      {library && (
        <MaterialLibrary kind="style" current={owner.merged.direction.style}
          onPick={(id) => { patchOwn(owner.id, { style: id }); markUsed(id); setLibrary(false) }} onClose={() => setLibrary(false)} />
      )}
    </div>
  )
}
