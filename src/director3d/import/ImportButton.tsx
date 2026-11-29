import { useState } from 'react'

import { t } from '../../platform/i18n'
import { stroke } from '../../ui/icons'
import { useDirector } from '../store'
import { useSceneImport } from './run'
import { SceneImportDialog } from './SceneImportDialog'

const IconImport = () => stroke(18, (
  <>
    <rect x="2.5" y="4" width="12" height="11" rx="2" />
    <path d="M2.5 12.5l3.5-3 3 2.5 2-1.5 3.5 3" />
    <path d="M16 2.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z" />
  </>
))

export function ImportButton() {
  const nodeId = useDirector((s) => s.nodeId)
  const busy = useSceneImport((s) => (nodeId ? s[nodeId]?.busy : false))
  const [open, setOpen] = useState(false)
  if (!nodeId) return null
  return (
    <div>
      <button className={`d3-nav-btn${open ? ' is-on' : ''}`} title={t('d3i.title')} onClick={() => setOpen(true)}>
        {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconImport />}
      </button>
      {open && <SceneImportDialog nodeId={nodeId} onClose={() => setOpen(false)} />}
    </div>
  )
}
