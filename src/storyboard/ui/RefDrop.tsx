import { useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { endRef, REF_MIME, useRefDrag } from '../../canvas/refDrag'
import { useReel } from '../../canvas/store'
import { REF_KINDS, refBlock, type RefKind } from '../../generation/refs'
import { toast } from '../../ui/Toast'
import '../../styles/script.css'

type Reason = 'type' | 'duplicate' | 'limit' | 'model'

function check(source: string, target: string): Reason | null | 'invalid' {
  const { nodes, edges } = useReel.getState()
  const from = nodes.find((n) => n.id === source)
  const to = nodes.find((n) => n.id === target)
  if (!from || !to || source === target) return 'invalid'
  if (!REF_KINDS.includes(from.type as RefKind)) return 'type'
  if (edges.some((e) => e.source === source && e.target === target)) return 'duplicate'
  const block = refBlock(to, from.type as RefKind)
  return block === 'limit' ? 'limit' : block ? 'model' : null
}

export function RefDrop({ target, children }: { target: string; children: ReactNode }) {
  const source = useRefDrag((s) => s.source)
  const [over, setOver] = useState(false)
  const state = source && over ? (check(source, target) ? 'is-bad' : 'is-ok') : ''
  const drop = (id: string) => {
    endRef()
    setOver(false)
    const reason = check(id, target)
    if (reason === 'invalid') return
    if (reason) return toast(t(`p2.ref.${reason}`), true)
    useReel.getState().link(id, target)
  }
  return (
    <div className="cr-p2-refzone">
      {children}
      {source && (
        <div
          className={`cr-p2-refmask ${state}`}
          onDragOver={(e) => { if (e.dataTransfer.types.includes(REF_MIME)) { e.preventDefault(); e.stopPropagation(); setOver(true) } }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => { e.preventDefault(); e.stopPropagation(); drop(e.dataTransfer.getData(REF_MIME)) }}
        >
          {t('p2.refHint')}
        </div>
      )}
    </div>
  )
}
