import { useRef, useState } from 'react'

import { useBot } from '../../agent/bot'
import { useUi } from '../../canvas/ui/uiState'
import { t } from '../../platform/i18n'
import { IconChevron, IconPlus } from '../../ui/icons'
import { Popover } from '../../ui/Popover'

interface Props { className: string; disabled?: boolean; onCanvas: () => void; onAgent: () => void }

export function ApplyButton({ className, disabled, onCanvas, onAgent }: Props) {
  const picking = useUi((s) => !!s.pickTo)
  const agent = useBot((s) => s.enabled !== false)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const run = (fn: () => void) => () => { setOpen(false); fn() }
  if (picking) return <button className={className} disabled={disabled} onClick={onCanvas}>{t('massets.add')}</button>
  return (
    <>
      <button ref={ref} className={className} disabled={disabled} onClick={() => setOpen(!open)}><IconPlus size={14} />{t('massets.addTo')}<IconChevron size={10} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-zoom-menu cr-lib-menu">
        <button onClick={run(onCanvas)}>{t('massets.addToCanvas')}</button>
        {agent && <button onClick={run(onAgent)}>{t('massets.toAgent')}</button>}
      </Popover>
    </>
  )
}
