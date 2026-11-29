import { NodeResizer, type NodeProps } from '@xyflow/react'
import { useEffect, useRef, useState } from 'react'

import { capacity, fillSlot, gridOf, relayout, slotAt, type Board } from '../canvas/board'
import { fitGroup } from '../canvas/commands'
import { childrenOf } from '../canvas/derived'
import { t } from '../platform/i18n'
import { groupKind } from '../script/scriptBatch'
import { useReel, type NodeOf } from '../canvas/store'
import { pickFiles } from '../ui/files'
import { IconPlus } from '../ui/icons'
import { attempt, toast } from '../ui/Toast'
import '../styles/canvas.css'

function useRefit(id: string, on: boolean) {
  const sizes = useReel((s) => childrenOf(s.nodes, id).filter((n) => n.measured?.width).map((n) => `${n.id}:${n.measured!.width}x${n.measured!.height}`).join(' '))
  const seen = useRef(new Map<string, string>())
  useEffect(() => {
    const next = new Map(sizes ? sizes.split(' ').map((e) => e.split(':') as [string, string]) : [])
    const resized = [...next].some(([n, wh]) => seen.current.has(n) && seen.current.get(n) !== wh)
    seen.current = next
    if (resized && on) fitGroup(id)
  }, [id, sizes, on])
}

function Slots({ id, board }: { id: string; board: Board }) {
  const key = useReel((s) => {
    const cells = childrenOf(s.nodes, id)
    return cells.some((n) => n.dragging) ? null : cells.map((n) => `${n.id}@${Math.round(n.position.x)},${Math.round(n.position.y)}`).sort().join(' ')
  })
  const count = useReel((s) => childrenOf(s.nodes, id).length)
  const { cols, rows } = gridOf(count, board)
  useEffect(() => { if (key !== null) relayout(id) }, [id, key])
  const add = () => {
    if (count >= capacity(board)) return toast(t('board.full'), true)
    attempt(pickFiles('image/*', false).then(async ([picked]) => {
      if (!picked) return
      await fillSlot(id, picked)
      toast(t('board.added'))
    }))
  }
  return (
    <>
      {Array.from({ length: board.free ? 0 : cols * rows - count }, (_, i) => {
        const { x, y, w, h } = slotAt(count + i, cols, board)
        return (
          <button key={i} className="cr-slot nodrag" style={{ left: x, top: y, width: w, height: h }} onClick={add}>
            <IconPlus size={22} /><span>{t('board.cell')}</span>
          </button>
        )
      })}
    </>
  )
}

function VideoStatus({ id }: { id: string }) {
  const key = useReel((s) => childrenOf(s.nodes, id).filter((n) => n.type === 'video')
    .map((n) => (n.data.job ? 'generating' : n.data.error ? 'failed' : n.data.outputs.length ? 'done' : 'pending')).join(' '))
  const states = key ? key.split(' ') : []
  return (
    <span className="cr-group-status">
      {(['done', 'generating', 'failed', 'pending'] as const).map((k) => {
        const count = states.filter((s) => s === k).length
        return count ? <span key={k} className={`is-${k}`}>{t(`groups.status.${k}`, count)}</span> : null
      })}
      <span>{t('groups.status.total', states.length)}</span>
    </span>
  )
}

export function GroupNode(props: NodeProps<NodeOf<'group'>>) {
  const node = props as unknown as NodeOf<'group'>
  const patch = useReel((s) => s.patch)
  const [editing, setEditing] = useState(false)
  const board = node.data.board
  useRefit(node.id, !board)
  return (
    <div className={`cr-group${node.selected ? ' is-selected' : ''}${board ? ' is-board' : ''}`}>
      <NodeResizer isVisible={!!node.selected && !board} minWidth={200} minHeight={120} lineClassName="cr-group-line" handleClassName="cr-group-handle" />
      {board && <Slots id={node.id} board={board} />}
      <div className="cr-group-title">
        {editing ? (
          <input
            className="cr-node-title-input nodrag"
            autoFocus
            defaultValue={node.data.name}
            onBlur={(e) => { patch(node.id, { name: e.target.value.trim() || node.data.name }); setEditing(false) }}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur() }}
          />
        ) : (
          <span onDoubleClick={() => setEditing(true)}>{node.data.name}</span>
        )}
        {groupKind(node.data.scriptRef) === 'videos' && <VideoStatus id={node.id} />}
      </div>
    </div>
  )
}
