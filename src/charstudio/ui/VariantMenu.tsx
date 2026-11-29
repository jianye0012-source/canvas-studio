import { useRef, useState } from 'react'

import { AGE_OPTIONS, ageVersion, running, useCreation } from '../create'
import { t } from '../../platform/i18n'
import type { Subject } from '../../library/library'
import { IconSpark } from '../../ui/icons'
import { Popover } from '../../ui/Popover'

export function VariantMenu({ subject }: { subject: Subject }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const busy = useCreation((s) => running(s.stage))
  const age = (a: string) => {
    setOpen(false)
    void ageVersion(subject, a, t('p3s.ageVersionName', subject.name, t(`cs.f.age.${a}`)))
  }
  return (
    <>
      <button ref={ref} className="cr-cs-variant" disabled={busy} title={t('cs.variant.ages')} onClick={(e) => { e.stopPropagation(); setOpen(!open) }}><IconSpark size={14} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="top" className="cr-settings cr-cs-variants">
        <h5>{t('cs.variant.ages')}</h5>
        {AGE_OPTIONS.map((a) => <button key={a} onClick={() => age(a)}><IconSpark size={13} />{t(`cs.f.age.${a}`)}</button>)}
      </Popover>
    </>
  )
}
