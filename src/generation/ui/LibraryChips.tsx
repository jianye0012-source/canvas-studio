import { useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { subjectLink } from '../../library/library'
import type { ReelNode } from '../../canvas/store'
import { CharacterLibrary } from '../../library/ui/CharacterLibrary'
import { IconPerson } from '../../ui/icons'
import { addRef } from './pick'

export function CharacterChip({ node }: { node: ReelNode }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className={`cr-chip${open ? ' is-open' : ''}`} onClick={() => setOpen(true)}><IconPerson size={14} />{t('gen.characters')}</button>
      {open && createPortal(<CharacterLibrary onPick={(s) => addRef(node, s.image, 'image', s.name, subjectLink(s))} onClose={() => setOpen(false)} />, document.body)}
    </>
  )
}
