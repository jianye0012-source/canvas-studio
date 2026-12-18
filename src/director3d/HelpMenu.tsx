import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import { IconClose, IconHelp } from '../ui/icons'
import { Popover } from '../ui/Popover'
import { useDirector } from './store'

/** The original's two columns of shortcuts; C (move the camera to the view) is ours and closes the first column. */
const COLUMNS: [string, string[]][][] = [
  [['top', ['T']], ['reset', ['H']], ['move', ['V']], ['rotate', ['R']], ['scale', ['F']], ['fly', ['WASDQE']], ['applyView', ['C']]],
  [['front', ['Y']], ['snap', ['X']], ['group', ['Ctrl', 'G']], ['ungroup', ['Ctrl', 'Shift', 'D']], ['undo', ['Ctrl', 'Z']], ['delete', ['Del']]],
]
const GUIDE = [1, 2, 3, 4, 5, 6]

/** A card above the help button that any click or Escape puts away, as the original's is. */
function KeysCard({ onClose }: { onClose: () => void }) {
  const mask = useRef<HTMLDivElement>(null)
  const left = useDirector((s) => (s.navOpen ? 281 : 48)) + 8
  useEffect(() => mask.current?.focus(), [])
  return (
    <div ref={mask} className="d3-keys-mask" tabIndex={-1} onPointerDown={onClose} onKeyDown={(e) => { if (e.key !== 'Escape') return; e.stopPropagation(); onClose() }}>
      <div className="d3-keys" role="dialog" aria-label={t('d3.shortcuts')} style={{ left }} onPointerDown={(e) => e.stopPropagation()}>
        <h2>{t('d3.shortcuts')}</h2>
        <div className="d3-keys-cols">
          {COLUMNS.map((column, i) => (
            <div key={i}>
              {column.map(([id, keys]) => <div key={id} className="d3-keys-row"><span>{t(`d3.key.${id}`)}</span><span>{keys.map((k) => <kbd key={k}>{k}</kbd>)}</span></div>)}
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

export function Help() {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [sheet, setSheet] = useState<'keys' | 'guide' | null>(null)
  const show = (s: 'keys' | 'guide') => { setSheet(s); setOpen(false) }
  return (
    <>
      <button ref={setAnchor} className="d3-nav-btn d3-help-btn" title={t('d3.help')} onClick={() => setOpen(!open)}><IconHelp size={20} /></button>
      <Popover anchor={anchor} open={open} onClose={() => setOpen(false)} placement="top" className="d3-menu">
        <button className="cr-menu-item" onClick={() => show('keys')}>{t('d3.shortcuts')}</button>
        <button className="cr-menu-item" onClick={() => show('guide')}>{t('d3.guide')}</button>
      </Popover>
      {sheet === 'keys' && <KeysCard onClose={() => setSheet(null)} />}
      {sheet === 'guide' && createPortal(
        <div className="d3-sheet-mask" onClick={() => setSheet(null)}>
          <div className="d3-sheet" onClick={(e) => e.stopPropagation()}>
            <header><b>{t('d3.guide')}</b><button onClick={() => setSheet(null)}><IconClose size={18} /></button></header>
            {GUIDE.map((n) => <div key={n} className="d3-sheet-row d3-guide-row"><kbd>{n}</kbd><span>{t(`d3.guide.${n}`)}</span></div>)}
          </div>
        </div>,
        document.body,
      )}
    </>
  )
}
