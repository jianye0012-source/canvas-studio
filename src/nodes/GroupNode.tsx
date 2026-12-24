import { NodeResizer, type NodeProps } from '@xyflow/react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'

import { capacity, fillSlot, gridOf, liveOrder, relayout, slotAt, type Board } from '../canvas/board'
import { coverGroup, fitGroup } from '../canvas/commands'
import { childrenOf } from '../canvas/derived'
import { t } from '../platform/i18n'
import { groupKind } from '../script/scriptBatch'
import { useReel, type NodeOf, type ReelNode } from '../canvas/store'
import { pickFiles, type Picked } from '../ui/files'
import { loadHistory, useHistory } from '../library/library'
import { recordUploads } from '../library/uploads'
import { Popover } from '../ui/Popover'
import { IconPlus } from '../ui/icons'
import { NodeName } from './NodeName'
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

const dragsInto = (n: ReelNode, id: string) => !!n.dragging && (n.parentId === id || (!n.parentId && n.type === 'image'))

function useLiveOrder(id: string) {
  const drag = useReel((s) => {
    const cell = s.nodes.find((n) => dragsInto(n, id))
    return cell ? `${cell.id}@${Math.round(cell.position.x)},${Math.round(cell.position.y)}` : ''
  })
  const last = useRef<{ cell: string; at: { x: number; y: number } } | null>(null)
  useEffect(() => {
    const { nodes, edges, setGraph } = useReel.getState()
    if (drag) {
      const live = liveOrder(nodes, id)
      if (!live) {
        if (last.current) relayout(id)
        last.current = null
        return
      }
      last.current = { cell: live.cell, at: live.at }
      if (live.nodes.some((n, i) => n.position !== nodes[i].position && (n.position.x !== nodes[i].position.x || n.position.y !== nodes[i].position.y))) setGraph(live.nodes, edges)
      return
    }
    const done = last.current
    if (!done) return
    last.current = null
    setGraph(nodes.map((n) => (n.id === done.cell && n.parentId === id ? { ...n, position: done.at } : n)), edges)
    relayout(id)
  }, [id, drag])
}

function Slots({ id, board }: { id: string; board: Board }) {
  useLiveOrder(id)
  const key = useReel((s) => {
    const cells = childrenOf(s.nodes, id)
    return s.nodes.some((n) => dragsInto(n, id)) ? null : cells.map((n) => `${n.id}@${Math.round(n.position.x)},${Math.round(n.position.y)}`).sort().join(' ')
  })
  const count = useReel((s) => childrenOf(s.nodes, id).length)
  const { cols, rows } = gridOf(count, board)
  useEffect(() => { if (key !== null) relayout(id) }, [id, key])
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const [history, setHistory] = useState(false)
  const entries = useHistory((s) => s.entries)
  const fill = (picked?: Picked) => {
    if (!picked) return
    attempt(fillSlot(id, picked).then(() => toast(t('board.added'))))
  }
  const open = (el: HTMLElement) => {
    if (count >= capacity(board)) return toast(t('board.full'), true)
    const { nodes, edges, setGraph } = useReel.getState()
    setGraph(nodes.map((n) => (n.selected === (n.id === id) ? n : { ...n, selected: n.id === id })), edges)
    setHistory(false)
    setMenu(el)
  }
  const close = () => { setMenu(null); setHistory(false) }
  return (
    <>
      {Array.from({ length: board.free ? 0 : cols * rows - count }, (_, i) => {
        const { x, y, w, h } = slotAt(count + i, cols, board)
        return (
          <button key={i} className="cr-slot nodrag" style={{ left: x, top: y, width: w, height: h }} onClick={(e) => { e.stopPropagation(); open(e.currentTarget) }}>
            <IconPlus size={22} /><span>{t('board.cell')}</span>
          </button>
        )
      })}
      <Popover anchor={menu} open={!!menu} onClose={close} placement="bottom" className={history ? 'cr-slot-history' : 'cr-menu'}>
        {history && !entries.some((e) => e.kind === 'image' && !e.removed) && <div className="cr-side-empty">{t('ref.empty.history')}</div>}
        {history
          ? entries.filter((e) => e.kind === 'image' && !e.removed).slice(0, 60).map((e) => (
            <button key={e.src} title={e.name} onClick={() => { close(); fill({ url: e.src, kind: 'image', name: e.name, size: 0 }) }}><img src={e.src} loading="lazy" /></button>
          ))
          : (
            <>
              <button className="cr-menu-item" onClick={() => { close(); attempt(pickFiles('image/*', false).then(recordUploads).then(([picked]) => fill(picked))) }}>{t('board.fromLocal')}</button>
              <button className="cr-menu-item" onClick={() => { setHistory(true); void loadHistory() }}>{t('board.fromHistory')}</button>
            </>
          )}
      </Popover>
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
  const board = node.data.board
  useRefit(node.id, !board)
  return (
    <div
      className={`cr-group${node.selected ? ' is-selected' : ''}${board ? ' is-board' : ''}${node.data.color ? ' is-tinted' : ''}`}
      style={node.data.color ? { '--group-color': node.data.color } as CSSProperties : undefined}
    >
      <NodeResizer isVisible={!!node.selected && !board} minWidth={120} minHeight={80} lineClassName="cr-group-line" handleClassName="cr-group-handle" onResizeEnd={() => coverGroup(node.id)} />
      {board && <Slots id={node.id} board={board} />}
      <div className="cr-group-title">
        <NodeName node={node} />
        {groupKind(node.data.scriptRef) === 'videos' && <VideoStatus id={node.id} />}
      </div>
    </div>
  )
}
