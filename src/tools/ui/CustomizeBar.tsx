import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { useEscape } from '../../ui/escape'
import { attempt } from '../../ui/Toast'
import { IconClose } from '../../ui/icons'
import { moved, orderedIds, prefsFor, resetBar, setBar, useToolbarPrefs } from '../toolbarPrefs'
import { LAYOUTS } from './layouts'
import type { BarKind } from './tools'
import '../../styles/toolbar-custom.css'

const slotName = (kind: BarKind, slot: string) => t(`tbc.${kind}.${slot}`)

export function CustomizeBar({ kind, onClose }: { kind: BarKind; onClose: () => void }) {
  useToolbarPrefs((s) => s.prefs[kind])
  const bar = prefsFor(kind, LAYOUTS[kind])
  const ids = orderedIds(LAYOUTS[kind], bar)
  const change = (order: string[], hidden: string[]) => attempt(setBar(kind, { order, hidden }))
  useEscape(onClose)
  return createPortal(
    <div className="cr-dialog-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cr-dialog cr-tbc" role="dialog" aria-label={t('tbc.title')}>
        <header>{t(`tbc.title.${kind}`)}<button aria-label={t('tbc.close')} onClick={onClose}><IconClose size={16} /></button></header>
        <p className="cr-tbc-hint">{t('tbc.hint')}</p>
        <ol className="cr-tbc-list">
          {ids.map((id, i) => {
            const shown = !bar.hidden.includes(id)
            return (
              <li key={id} className={shown ? '' : 'is-hidden'}>
                <label>
                  <input type="checkbox" checked={shown} onChange={() => change(ids, shown ? [...bar.hidden, id] : bar.hidden.filter((x) => x !== id))} />
                  {slotName(kind, id)}
                </label>
                <button title={t('tbc.up')} aria-label={t('tbc.up')} disabled={i === 0} onClick={() => change(moved(ids, id, -1), bar.hidden)}>↑</button>
                <button title={t('tbc.down')} aria-label={t('tbc.down')} disabled={i === ids.length - 1} onClick={() => change(moved(ids, id, 1), bar.hidden)}>↓</button>
              </li>
            )
          })}
        </ol>
        <footer>
          <button onClick={() => attempt(resetBar(kind))}>{t('tbc.reset')}</button>
          <button className="is-primary" onClick={onClose}>{t('tbc.done')}</button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
