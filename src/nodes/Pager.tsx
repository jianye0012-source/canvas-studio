import { useEffect, useState } from 'react'

import { t } from '../platform/i18n'
import { useReel, type ReelNode } from '../canvas/store'
import { IconCheck, IconChevronRight } from '../ui/icons'
import '../styles/canvas.css'

const UNDO_MS = 6000

export function Pager({ node }: { node: ReelNode }) {
  const patch = useReel((s) => s.patch)
  const [kept, setKept] = useState<{ outputs: string[]; current: number } | null>(null)
  const { outputs, current } = node.data
  useEffect(() => {
    if (!kept) return
    const id = setTimeout(() => setKept(null), UNDO_MS)
    return () => clearTimeout(id)
  }, [kept])
  if (kept && outputs.length === 1 && outputs[0] === kept.outputs[kept.current]) {
    return (
      <div className="cr-pager cr-pager-undo nodrag">
        <span>{t('node.keptOne', kept.outputs.length)}</span>
        <button onClick={() => { patch(node.id, kept); setKept(null) }}>{t('node.keepUndo')}</button>
      </div>
    )
  }
  if (outputs.length < 2) return null
  return (
    <div className="cr-pager nodrag">
      <button onClick={() => patch(node.id, { current: (current - 1 + outputs.length) % outputs.length })} style={{ transform: 'scaleX(-1)' }}><IconChevronRight /></button>
      <span>{current + 1}/{outputs.length}</span>
      <button onClick={() => patch(node.id, { current: (current + 1) % outputs.length })}><IconChevronRight /></button>
      <button className="cr-pager-keep" title={t('node.keepOnly')} onClick={() => { setKept({ outputs, current }); patch(node.id, { outputs: [outputs[current]], current: 0 }) }}><IconCheck /></button>
    </div>
  )
}
