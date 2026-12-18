import { useConnection, useReactFlow } from '@xyflow/react'
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { create } from 'zustand'

import { loops } from '../../generation/refs'
import { t } from '../../platform/i18n'
import { useReel } from '../store'
import '../../styles/links.css'

const PILL_MS = 600
const TILT = 6

interface Hover { target: string | null; invalid: boolean; blocked: string[]; tilt: [number, number] }

export const useLinkHover = create<Hover>(() => ({ target: null, invalid: false, blocked: [], tilt: [0, 0] }))

const IDLE: Hover = { target: null, invalid: false, blocked: [], tilt: [0, 0] }

export function linkState(edges: { source: string; target: string }[], from: string, outgoing: boolean, over: string | null, parent?: string): Pick<Hover, 'target' | 'invalid' | 'blocked'> {
  const linked = edges.filter((e) => (outgoing ? e.source === from : e.target === from)).map((e) => (outgoing ? e.target : e.source))
  const blocked = [from, ...linked]
  if (!over || blocked.includes(over) || over === parent) return { target: null, invalid: false, blocked }
  const [source, target] = outgoing ? [from, over] : [over, from]
  return { target: over, invalid: loops(source, target), blocked }
}

export function LinkFeedback() {
  const rf = useReactFlow()
  const conn = useConnection()
  const edges = useReel((s) => s.edges)
  const invalid = useLinkHover((s) => s.invalid)
  const [pill, setPill] = useState(false)
  const from = conn.inProgress ? conn.fromNode.id : null
  const outgoing = conn.inProgress && conn.fromHandle?.type === 'source'
  const to = conn.inProgress ? conn.to : null
  useEffect(() => {
    if (!from || !to) return useLinkHover.setState(IDLE)
    const parent = rf.getNode(from)?.parentId
    const over = rf.getIntersectingNodes({ x: to.x, y: to.y, width: 1, height: 1 }).filter((n) => n.type !== 'group').pop()
    const state = linkState(edges, from, !!outgoing, over?.id ?? null, parent)
    const box = over && rf.getInternalNode(over.id)
    let tilt: [number, number] = [0, 0]
    if (state.target && box?.measured.width && box.measured.height) {
      const { x, y } = box.internals.positionAbsolute
      const dx = (to.x - x) / box.measured.width - 0.5
      const dy = (to.y - y) / box.measured.height - 0.5
      tilt = [Math.round(-dy * 2 * TILT * 10) / 10, Math.round(dx * 2 * TILT * 10) / 10]
    }
    useLinkHover.setState({ ...state, tilt })
  }, [from, outgoing, to?.x, to?.y, edges, rf])
  useEffect(() => () => useLinkHover.setState(IDLE), [])
  useEffect(() => {
    setPill(false)
    if (!invalid) return
    const id = setTimeout(() => setPill(true), PILL_MS)
    return () => clearTimeout(id)
  }, [invalid])
  if (!pill || !invalid || !to) return null
  const at = rf.flowToScreenPosition(to)
  return createPortal(<div className="cr-link-pill" style={{ left: at.x + 14, top: at.y + 14 }}>{t('refs.loop')}</div>, document.body)
}
