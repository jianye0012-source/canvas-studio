import { useState } from 'react'

import { t } from '../../platform/i18n'
import { COMPOSITIONS, RHYTHMS } from '../catalog'
import { CompositionDiagram, RhythmDiagram } from './diagrams'
import { gridKeys, PickerFrame } from './frame'
import { patchOwn, type Owner } from './owner'

export function CompositionPicker({ owner, onClose }: { owner: Owner; onClose: () => void }) {
  const current = owner.merged.direction.composition
  const [hover, setHover] = useState(current)
  const shown = hover ?? current
  return (
    <PickerFrame owner={owner} category="composition" onClose={onClose}>
      <div className="cr-dir-grid is-comp" onKeyDown={gridKeys}>
        {COMPOSITIONS.map(({ id }) => {
          const on = id === current
          return (
            <button key={id} data-item aria-pressed={on} className={`cr-dir-comp${on ? ' is-active' : ''}`} onMouseEnter={() => setHover(id)} onFocus={() => setHover(id)}
              onClick={() => patchOwn(owner.id, { composition: on ? undefined : id })}>
              <CompositionDiagram id={id} />
              <span>{t(`dir.comp.${id}`)}</span>
            </button>
          )
        })}
      </div>
      {shown && <p className="cr-dir-desc"><b>{t(`dir.comp.${shown}`)}</b>{t(`dir.comp.${shown}.desc`)}</p>}
    </PickerFrame>
  )
}

export function RhythmPicker({ owner, onClose }: { owner: Owner; onClose: () => void }) {
  const current = owner.merged.direction.rhythm
  return (
    <PickerFrame owner={owner} category="rhythm" onClose={onClose}>
      <div className="cr-dir-list" onKeyDown={gridKeys}>
        {RHYTHMS.map(({ id, shots }) => {
          const on = id === current
          return (
            <button key={id} data-item aria-pressed={on} className={`cr-dir-rhythm-row${on ? ' is-active' : ''}`} onClick={() => patchOwn(owner.id, { rhythm: on ? undefined : id })}>
              <b>{t(`dir.rhythm.${id}`)}</b>
              <RhythmDiagram shots={shots} />
              <small>{t(`dir.rhythm.${id}.desc`)}</small>
            </button>
          )
        })}
      </div>
    </PickerFrame>
  )
}
