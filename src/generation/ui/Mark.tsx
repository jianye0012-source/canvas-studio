import { useEffect, type MouseEvent, type RefObject } from 'react'

import { t } from '../../platform/i18n'
import { liveMarks, useMarking } from '../marks'
import { nodeById, useReel, type ReelNode } from '../../canvas/store'
import { stroke } from '../../ui/icons'
import { insertAtCaret } from './PromptBox'
import '../../styles/generation.css'

const IconMark = () => stroke(12, <><path d="M10 17s5.5-5 5.5-9a5.5 5.5 0 00-11 0c0 4 5.5 9 5.5 9z" /><circle cx="10" cy="8" r="1.8" /></>)

const stop = () => useMarking.setState({ target: null, area: null })

export function MarkChip({ node, area }: { node: ReelNode; area: RefObject<HTMLDivElement | null> }) {
  const active = useMarking((s) => s.target === node.id)
  useEffect(() => {
    if (!active) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') stop() }
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('keydown', key)
      stop()
    }
  }, [active])
  return (
    <button className={`cr-chip${active ? ' is-open' : ''}`} title={t('mark.hint')} onClick={() => (active ? stop() : useMarking.setState({ target: node.id, area: area.current }))}>
      <IconMark />{t('mark.chip')}
    </button>
  )
}

export function MarkLayer({ node }: { node: ReelNode }) {
  const target = useMarking((s) => s.target)
  const linked = useReel((s) => !!target && s.edges.some((e) => e.source === node.id && e.target === target))
  const marks = useReel((s) => (target ? s.nodes.find((n) => n.id === target)?.data.marks : undefined))
  const prompt = useReel((s) => (target ? s.nodes.find((n) => n.id === target)?.data.prompt ?? '' : ''))
  const live = liveMarks(prompt)
  if (!target || !linked) return null
  const add = (e: MouseEvent<HTMLDivElement>) => {
    e.stopPropagation()
    const r = e.currentTarget.getBoundingClientRect()
    const owner = nodeById(target)!
    const next = [...(owner.data.marks ?? []), { node: node.id, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }]
    useReel.getState().patch(target, { marks: next })
    insertAtCaret(nodeById(target)!, useMarking.getState().area, `${t('mark.token', next.length)} `)
  }
  return (
    <div className="cr-mark-layer nodrag" onClick={add} onPointerDown={(e) => e.stopPropagation()}>
      {(marks ?? []).map((m, i) => (m.node === node.id && live.has(i + 1) ? <span key={i} className="cr-mark-dot" style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%` }}>{i + 1}</span> : null))}
    </div>
  )
}
