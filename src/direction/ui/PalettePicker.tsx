import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { confirmDelete } from '../../ui/ask'
import { IconClose, IconPlus } from '../../ui/icons'
import { PALETTES } from '../catalog'
import type { Palette } from '../direction'
import { gradeOf } from '../grade'
import { paletteName } from '../labels'
import { deletePalette, loadPalettes, usePalettes } from '../userPalettes'
import { PaletteStrip } from './diagrams'
import { gridKeys, PickerFrame, Tabs } from './frame'
import { patchOwn, type Owner } from './owner'
import { PaletteBuilder } from './PaletteBuilder'

const TABS = ['builtin', 'mine', 'new'] as const

type Tab = typeof TABS[number]

const same = (a: Palette | undefined, b: Palette) => !!a && (a.id && b.id ? a.id === b.id : a.colors.join() === b.colors.join())

function Card({ p, active, onPick, onDelete }: { p: Palette; active: boolean; onPick: () => void; onDelete?: () => void }) {
  return (
    <div className={`cr-dir-pal${active ? ' is-active' : ''}`}>
      <button data-item aria-pressed={active} title={p.colors.join(' ')} onClick={onPick}>
        <PaletteStrip colors={p.colors} />
        <span>{paletteName(p)}</span>
      </button>
      {onDelete && <button className="cr-dir-del" aria-label={t('home.delete')} onClick={onDelete}><IconClose size={12} /></button>}
    </div>
  )
}

export function PalettePicker({ owner, onClose }: { owner: Owner; onClose: () => void }) {
  const saved = usePalettes((s) => s.saved)
  const [tab, setTab] = useState<Tab>('builtin')
  useEffect(() => { void loadPalettes() }, [])
  const current = owner.merged.direction.palette
  const pick = (p: Palette) => patchOwn(owner.id, { palette: same(current, p) ? undefined : { id: p.id, name: p.name, colors: p.colors, grade: current?.grade } })
  return (
    <PickerFrame owner={owner} category="palette" onClose={onClose} tabs={<Tabs value={tab} options={TABS} label={(v) => t(`dir.palette.tab.${v}`)} onChange={setTab} />}>
      {tab === 'builtin' && (
        <div className="cr-dir-grid is-pal" onKeyDown={gridKeys}>
          {PALETTES.map((p) => <Card key={p.id} p={p} active={same(current, p)} onPick={() => pick(p)} />)}
        </div>
      )}
      {tab === 'mine' && (
        <>
          <div className="cr-dir-grid is-pal" onKeyDown={gridKeys}>
            {saved.map((p) => (
              <Card key={p.id} p={p} active={same(current, p)} onPick={() => pick(p)}
                onDelete={() => void confirmDelete(p.name).then((ok) => ok && deletePalette(p.id))} />
            ))}
          </div>
          {!saved.length && <p className="cr-dir-empty">{t('dir.palette.noneMine')}</p>}
          <button className="cr-dir-act is-wide" onClick={() => setTab('new')}><IconPlus size={14} />{t('dir.palette.create')}</button>
        </>
      )}
      {tab === 'new' && <PaletteBuilder start={current?.colors} onSaved={(p) => { patchOwn(owner.id, { palette: p }); setTab('mine') }} />}
      {tab !== 'new' && current && (
        <div className="cr-dir-desc">
          <p><b>{paletteName(current)}</b>{current.colors.join('  ')}</p>
          <label className="cr-dir-grade" title={t('dir.palette.gradeTip')}>
            {t('dir.palette.grade')}
            <input type="range" min={0} max={1} step={0.05} value={gradeOf(current)} onChange={(e) => patchOwn(owner.id, { palette: { ...current, grade: Number(e.target.value) } })} />
            <b>{gradeOf(current) ? `${Math.round(gradeOf(current) * 100)}%` : t('dir.palette.gradeOff')}</b>
          </label>
        </div>
      )}
    </PickerFrame>
  )
}
