import { useEffect, useState } from 'react'

import { t } from '../../platform/i18n'
import { allMaterials, loadMaterials, markUsed, materialName, materialOf, useMaterials, type Material } from '../../generation/materials'
import { IconPlus } from '../../ui/icons'
import { LIGHTING, STYLING } from '../looks'
import { gridKeys, PickerFrame, Tabs } from './frame'
import { patchOwn, type Owner } from './owner'

const TABS = ['looks', 'mine', 'refine'] as const

type Tab = typeof TABS[number]

const GROUPS = ['photo', 'anime', 'illustration', '3d']

function Card({ m, active, onPick, onHover }: { m: Material; active: boolean; onPick: () => void; onHover: () => void }) {
  return (
    <button data-item className={`cr-dir-look${active ? ' is-active' : ''}`} aria-pressed={active} onClick={onPick} onMouseEnter={onHover} onFocus={onHover}>
      {m.preview ? <img src={m.preview} alt="" loading="lazy" decoding="async" /> : <span className="cr-dir-look-blank">{m.lora ? 'LoRA' : 'Aa'}</span>}
      <span>{materialName(m)}</span>
    </button>
  )
}

const describe = (m: Material | undefined) => (!m ? '' : m.builtin ? t(`style.${m.id}.desc`) : m.prompt || t('dir.style.loraOnly', m.lora ?? ''))

function Refine({ owner }: { owner: Owner }) {
  const field = (key: 'lighting' | 'styling', table: Record<string, string>) => (
    <section className="cr-dir-refine">
      <h5>{t(`dir.${key}`)}</h5>
      <div className="cr-dir-chips" onKeyDown={gridKeys}>
        {Object.keys(table).map((k) => {
          const on = owner.merged.direction[key] === k
          return (
            <button key={k} data-item aria-pressed={on} className={on ? 'is-active' : ''} title={table[k]} onClick={() => patchOwn(owner.id, { [key]: on ? undefined : k })}>
              {t(`dir.${key}.${k}`)}
            </button>
          )
        })}
      </div>
    </section>
  )
  return <div className="cr-dir-refines">{field('lighting', LIGHTING)}{field('styling', STYLING)}</div>
}

export function StylePicker({ owner, onClose, onLibrary }: { owner: Owner; onClose: () => void; onLibrary: () => void }) {
  useMaterials((s) => s.custom)
  const [tab, setTab] = useState<Tab>('looks')
  const current = owner.merged.direction.style
  const [hover, setHover] = useState<string | undefined>(current)
  useEffect(() => { void loadMaterials() }, [])
  const pick = (id: string) => {
    patchOwn(owner.id, { style: current === id ? undefined : id })
    markUsed(id)
  }
  const styles = allMaterials().filter((m) => m.kind === 'style')
  const grid = (list: Material[], keys = true) => (
    <div className="cr-dir-grid is-looks" onKeyDown={keys ? gridKeys : undefined}>
      {list.map((m) => <Card key={m.id} m={m} active={m.id === current} onPick={() => pick(m.id)} onHover={() => setHover(m.id)} />)}
    </div>
  )
  const shown = materialOf(hover ?? current)
  return (
    <PickerFrame owner={owner} category="style" onClose={onClose} tabs={<Tabs value={tab} options={TABS} label={(v) => t(`dir.style.tab.${v}`)} onChange={setTab} />}>
      {tab === 'looks' && (
        <div onKeyDown={gridKeys}>
          {GROUPS.map((g) => (
            <section key={g} className="cr-dir-group">
              <h5>{t(`shell.category.${g}`)}</h5>
              {grid(styles.filter((m) => m.builtin && m.group === g), false)}
            </section>
          ))}
        </div>
      )}
      {tab === 'mine' && (
        <>
          {grid(styles.filter((m) => !m.builtin))}
          {!styles.some((m) => !m.builtin) && <p className="cr-dir-empty">{t('dir.style.noneMine')}</p>}
          <button className="cr-dir-act is-wide" onClick={onLibrary}><IconPlus size={14} />{t('dir.style.library')}</button>
        </>
      )}
      {tab === 'refine' && <Refine owner={owner} />}
      {tab !== 'refine' && shown && <p className="cr-dir-desc"><b>{materialName(shown)}</b>{describe(shown)}</p>}
    </PickerFrame>
  )
}
