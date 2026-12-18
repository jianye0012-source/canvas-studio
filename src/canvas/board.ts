import type { CSSProperties } from 'react'

import { groupNodes, nextGroupName } from './commands'
import type { GridPart } from '../tools/image/transform'
import { t } from '../platform/i18n'
import { BASE, sizeFor } from './layout'
import { loadImage, uploadCanvas } from '../platform/media'
import { ratioOf } from '../generation/models'
import { freeSpot, rightOf } from './placement'
import { currentOutput, isKind, useReel, withData, type NodeOf, type NodePatch, type ReelNode } from './store'
import type { Picked } from '../ui/files'

export interface Board { cols: number; rows?: number; ratio: string; numbers?: boolean; free?: Record<string, number[]> }

export type Resolution = '2k' | '4k'

export const RATIOS = ['21:9', '16:9', '4:3', '1:1', '3:4', '9:16']
export const MAX_GRID = 5
const INSET = 4
const GAP = 4
const CELL = 540
const CELL_GAP = 60
const FILL = '#171717'
const LONG: Record<Resolution, number> = { '2k': 2048, '4k': 4096 }

const groupOf = (nodes: ReelNode[], id: string) => nodes.find((n): n is NodeOf<'group'> => n.id === id && isKind(n, 'group'))

export const cellsOf = (nodes: ReelNode[], id: string) => nodes.filter((n) => n.parentId === id)
  .sort((a, b) => (Math.abs(a.position.y - b.position.y) > 8 ? a.position.y - b.position.y : a.position.x - b.position.x))

export function gridOf(count: number, board: Board) {
  const cols = Math.min(MAX_GRID, Math.max(1, board.cols))
  return { cols, rows: Math.max(Math.ceil(Math.max(1, count) / cols), Math.min(MAX_GRID, board.rows ?? 1)) }
}

export const capacity = (board: Board) => (board.rows ? Math.min(MAX_GRID, board.cols) * Math.min(MAX_GRID, board.rows) : MAX_GRID * MAX_GRID)

export const slotAt = (i: number, cols: number, board: Board) => {
  const [w, h] = sizeFor(ratioOf(board.ratio))
  return { x: INSET + (i % cols) * (w + GAP), y: INSET + Math.floor(i / cols) * (h + GAP), w, h }
}

export function liveOrder(nodes: ReelNode[], id: string): { nodes: ReelNode[]; cell: string; at: { x: number; y: number } } | null {
  const group = groupOf(nodes, id)
  const board = group?.data.board
  if (!group || !board || board.free) return null
  const cells = cellsOf(nodes, id)
  const [w, h] = sizeFor(ratioOf(board.ratio))
  const member = cells.find((n) => n.dragging)
  const [gw, gh] = [Number(group.style?.width ?? group.width ?? 0), Number(group.style?.height ?? group.height ?? 0)]
  const over = (n: ReelNode) => {
    const [cx, cy] = [n.position.x + w / 2 - group.position.x, n.position.y + h / 2 - group.position.y]
    return cx >= 0 && cy >= 0 && cx <= gw && cy <= gh
  }
  const dragged = member ?? (cells.length < capacity(board) ? nodes.find((n) => n.dragging && !n.parentId && n.type === 'image' && over(n)) : undefined)
  if (!dragged) return null
  const at = member ? dragged.position : { x: dragged.position.x - group.position.x, y: dragged.position.y - group.position.y }
  const { cols } = gridOf(member ? cells.length : cells.length + 1, board)
  const col = Math.min(cols - 1, Math.max(0, Math.floor((at.x + w / 2 - INSET) / (w + GAP))))
  const row = Math.max(0, Math.floor((at.y + h / 2 - INSET) / (h + GAP)))
  const order = cells.filter((n) => n !== dragged)
  const slot = Math.min(row * cols + col, order.length)
  order.splice(slot, 0, dragged)
  const index = new Map(order.map((n, i) => [n.id, i]))
  const place = (i: number) => { const { x, y } = slotAt(i, cols, board); return { x, y } }
  return {
    nodes: nodes.map((n) => (n.parentId === id && n !== dragged ? { ...n, position: place(index.get(n.id)!) } : n)),
    cell: dragged.id,
    at: place(slot),
  }
}

const kept = (free: Record<string, number[]>, cells: ReelNode[]) => cells.length === Object.keys(free).length
  && cells.every((n) => free[n.id] && Math.abs(n.position.x - free[n.id][0]) < 1 && Math.abs(n.position.y - free[n.id][1]) < 1)

const cellStyle = (i: number, w: number, h: number) => ({ width: w, height: h, '--cell-no': `"${String(i + 1).padStart(2, '0')}"` }) as CSSProperties

function placeFree(nodes: ReelNode[], id: string, board: Board): ReelNode[] {
  const free = board.free!
  const boxes = Object.values(free)
  const pad = Math.min(...boxes.map((b) => b[0]))
  const width = Math.max(...boxes.map((b) => b[0] + b[2])) + pad
  const height = Math.max(...boxes.map((b) => b[1] + b[3])) + pad
  const order = new Map(cellsOf(nodes, id).map((n, i) => [n.id, i]))
  return nodes.map((n): ReelNode => {
    if (n.id === id) return { ...n, width, height, style: { ...n.style, width, height } }
    const b = free[n.id]
    return b && n.parentId === id ? { ...n, className: board.numbers ? 'cr-cell is-numbered' : 'cr-cell', style: cellStyle(order.get(n.id)!, b[2], b[3]) } : n
  })
}

function place(nodes: ReelNode[], id: string): ReelNode[] {
  const board = groupOf(nodes, id)!.data.board!
  const cells = cellsOf(nodes, id)
  if (board.free) {
    if (kept(board.free, cells)) return placeFree(nodes, id, board)
    return place(setBoard(nodes, id, { free: undefined }), id)
  }
  const { cols, rows } = gridOf(cells.length, board)
  const [w, h] = sizeFor(ratioOf(board.ratio))
  const slot = new Map(cells.map((n, i) => [n.id, i]))
  return nodes.map((n): ReelNode => {
    if (n.id === id) {
      const width = 2 * INSET + cols * w + (cols - 1) * GAP
      const height = 2 * INSET + rows * h + (rows - 1) * GAP
      return { ...n, width, height, style: { ...n.style, width, height } }
    }
    const i = slot.get(n.id)
    if (i === undefined) return n
    const { x, y } = slotAt(i, cols, board)
    const style = cellStyle(i, w, h)
    return { ...n, position: { x, y }, className: board.numbers ? 'cr-cell is-numbered' : 'cr-cell', style }
  })
}

const pattern = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace('\\{0\\}', '\\d+')}$`)

const defaultGroupName = (name: string) => !name.trim() || pattern(t('board.name')).test(name) || pattern(`${t('node.group')} {0}`).test(name)

function named(nodes: ReelNode[], id: string): ReelNode[] {
  const group = groupOf(nodes, id)!
  const name = t('board.name', cellsOf(nodes, id).length)
  return defaultGroupName(group.data.name) && group.data.name !== name ? nodes.map((n) => (n.id === id ? withData(n, { name }) : n)) : nodes
}

function update(id: string, fn: (nodes: ReelNode[]) => ReelNode[]) {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(named(place(fn(nodes), id), id), edges)
}

export function relayout(id: string) {
  if (groupOf(useReel.getState().nodes, id)?.data.board) update(id, (list) => list)
}

const setBoard = (nodes: ReelNode[], id: string, board: Partial<Board>) =>
  nodes.map((n) => (n.id === id && isKind(n, 'group') ? { ...n, data: { ...n.data, board: { ...n.data.board!, ...board } } } : n))

const withRatio = (n: ReelNode, ratio: string) => withData(n, { settings: { ...n.data.settings, ratio } })

export function makeBoard(id: string) {
  const { nodes } = useReel.getState()
  const count = nodes.filter((n) => n.parentId === id).length
  const side = Math.ceil(Math.sqrt(count))
  const board: Board = { cols: side, rows: side, ratio: '16:9' }
  update(id, (list) => list.map((n) => {
    if (n.id === id) return withData(n, { board })
    return n.parentId === id ? withRatio(n, board.ratio) : n
  }))
}

const snap = (w: number, h: number) => RATIOS.reduce((a, b) => (Math.abs(Math.log(w / h / ratioOf(b))) < Math.abs(Math.log(w / h / ratioOf(a))) ? b : a))

const fromRatio = (ratio: string): [number, number] => {
  const a = ratioOf(ratio)
  return a >= 1 ? [Math.min(Math.round(a * BASE), 3 * BASE), BASE] : [BASE, Math.min(Math.round(BASE / a), 3 * BASE)]
}

const fromNatural = (w: number, h: number): [number, number] => (w >= h ? [Math.min(Math.round((w / h) * BASE), 16 * BASE), BASE] : [BASE, Math.min(Math.round((h / w) * BASE), 16 * BASE)])

export function gridBoard(
  source: ReelNode,
  { size: [iw, ih], parts }: { size: [number, number]; parts: GridPart[] },
  xs: number[],
  ys: number[],
  adjusted: boolean,
  cell: (p: GridPart) => NodePatch,
  name: string,
): string[] {
  const [cols, rows] = [xs.length - 1, ys.length - 1]
  const ratio = snap(Math.max(1, Math.floor(iw / cols)), Math.max(1, Math.floor(ih / rows)))
  const [uw, uh] = fromRatio(ratio)
  const [nw, nh] = fromNatural(iw, ih)
  const rects = parts.map(({ r, c, w, h }) => {
    if (!adjusted) return { x: c * uw, y: r * uh, w: uw, h: uh, ratio }
    const [x, y] = [Math.round(nw * xs[c]), Math.round(nh * ys[r])]
    return { x, y, w: Math.max(1, Math.round(nw * xs[c + 1]) - x), h: Math.max(1, Math.round(nh * ys[r + 1]) - y), ratio: snap(w, h) }
  })
  const pos = rects.map((b, i) => [b.x - rects[0].x + (parts[i].c - parts[0].c) * CELL_GAP, b.y - rects[0].y + (parts[i].r - parts[0].r) * CELL_GAP])
  const [x0, y0] = [Math.min(...pos.map((p) => p[0])), Math.min(...pos.map((p) => p[1]))]
  const origin = rightOf(source, Math.max(...pos.map((p, i) => p[0] + rects[i].w)) - x0, Math.max(...pos.map((p, i) => p[1] + rects[i].h)) - y0)
  const { addNode, link } = useReel.getState()
  const ids = parts.map((p, i) => {
    const id = addNode('image', { x: origin.x + pos[i][0] - x0, y: origin.y + pos[i][1] - y0 }, { aspect: p.w / p.h, ...cell(p) })
    link(source.id, id)
    return id
  })
  const group = groupNodes(ids, name, undefined, 1)!
  const by = new Map(ids.map((id, i) => [id, rects[i]]))
  const { nodes, edges, setGraph } = useReel.getState()
  const board: Board = { cols, rows, ratio, free: Object.fromEntries(nodes.filter((n) => n.parentId === group).map((n) => [n.id, [n.position.x, n.position.y, by.get(n.id)!.w, by.get(n.id)!.h]])) }
  // the group ends up selected, not its last cell, whose toolbar would cover the row above it
  setGraph(placeFree(nodes.map((n) => {
    const node = n.selected !== (n.id === group) ? { ...n, selected: n.id === group } : n
    if (n.id === group) return withData(node, { board })
    return by.has(n.id) ? withRatio(node, by.get(n.id)!.ratio) : node
  }), group, board), edges)
  return ids
}

const SENT_COL_GAP = 12
const SENT_ROW_GAP = 40

export function gridGroup(source: ReelNode, parts: GridPart[], name: (p: GridPart) => string): string[] {
  const sizes = parts.map((p) => sizeFor(p.w / p.h))
  const cols = [...new Set(parts.map((p) => p.c))].sort((a, b) => a - b)
  const rows = [...new Set(parts.map((p) => p.r))].sort((a, b) => a - b)
  const colW = cols.map((c) => Math.max(...sizes.filter((_, i) => parts[i].c === c).map((s) => s[0])))
  const rowH = rows.map((r) => Math.max(...sizes.filter((_, i) => parts[i].r === r).map((s) => s[1])))
  const left = (k: number) => colW.slice(0, k).reduce((a, w) => a + w + SENT_COL_GAP, 0)
  const top = (k: number) => rowH.slice(0, k).reduce((a, h) => a + h + SENT_ROW_GAP, 0)
  const origin = rightOf(source, left(cols.length) - SENT_COL_GAP, top(rows.length) - SENT_ROW_GAP)
  const { addNode, link } = useReel.getState()
  const ids = parts.map((p) => {
    const id = addNode('image', { x: origin.x + left(cols.indexOf(p.c)), y: origin.y + top(rows.indexOf(p.r)) }, { outputs: [p.url], aspect: p.w / p.h, name: name(p) })
    link(source.id, id)
    return id
  })
  const group = groupNodes(ids, nextGroupName(), undefined, 1)!
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n) => (n.selected !== (n.id === group) ? { ...n, selected: n.id === group } : n)), edges)
  return ids
}

export function setRatio(id: string, ratio: string) {
  update(id, (list) => setBoard(list, id, { ratio, free: undefined }).map((n) => (n.parentId === id ? withRatio(n, ratio) : n)))
}

export function setGrid(id: string, cols: number, rows?: number) {
  update(id, (list) => {
    const group = groupOf(list, id)!
    const board = { ...group.data.board!, cols, rows }
    const extra = new Set(cellsOf(list, id).slice(capacity(board)).map((n) => n.id))
    const [w, h] = sizeFor(ratioOf(board.ratio))
    let at = { x: group.position.x + 2 * INSET + cols * w + (cols - 1) * GAP + 120, y: group.position.y }
    return setBoard(list, id, { cols, rows, free: undefined }).map((n): ReelNode => {
      if (!extra.has(n.id)) return n
      const position = freeSpot(at, w, h)
      at = { x: position.x, y: position.y + h + 60 }
      return { ...n, parentId: undefined, position, className: undefined, style: undefined, measured: undefined }
    })
  })
}

export function toggleNumbers(id: string) {
  update(id, (list) => setBoard(list, id, { numbers: !groupOf(list, id)!.data.board!.numbers }))
}

export function clearGroup(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  const gone = new Set(nodes.filter((n) => n.parentId === id).map((n) => n.id))
  setGraph(nodes.filter((n) => !gone.has(n.id)), edges.filter((e) => !gone.has(e.source) && !gone.has(e.target)))
  relayout(id)
}

export function unboard(id: string) {
  const { nodes, edges, setGraph } = useReel.getState()
  setGraph(nodes.map((n): ReelNode => {
    if (n.id === id && isKind(n, 'group')) return { ...n, data: { ...n.data, board: undefined } }
    return n.parentId === id ? { ...n, className: undefined, style: undefined, measured: undefined } : n
  }), edges)
}

export async function fillSlot(id: string, picked: Picked) {
  const { nodes, addNode, setGraph } = useReel.getState()
  const group = groupOf(nodes, id)!
  const index = cellsOf(nodes, id).length
  const img = await loadImage(picked.url)
  const at = slotAt(index, gridOf(index + 1, group.data.board!).cols, group.data.board!)
  const added = addNode('image', at, { outputs: [picked.url], aspect: img.naturalWidth / img.naturalHeight, name: t('board.item', index + 1) })
  const next = useReel.getState()
  setGraph(next.nodes.map((n) => (n.id === added ? withRatio({ ...n, parentId: id, selected: false }, group.data.board!.ratio) : n)), next.edges)
  relayout(id)
}

function cover(g: CanvasRenderingContext2D, img: HTMLImageElement, x: number, y: number, w: number, h: number) {
  const [iw, ih] = [img.naturalWidth, img.naturalHeight]
  const [sw, sh] = iw / ih > w / h ? [ih * (w / h), ih] : [iw, iw / (w / h)]
  g.drawImage(img, (iw - sw) / 2, (ih - sh) / 2, sw, sh, x, y, w, h)
}

function number(g: CanvasRenderingContext2D, n: number, x: number, y: number, w: number, h: number, px: number) {
  const pad = Math.max(4, Math.min(14, Math.round(0.035 * Math.min(w, h))))
  const text = String(n).padStart(2, '0')
  g.save()
  g.font = `600 ${px}px ui-sans-serif, system-ui, sans-serif`
  g.textBaseline = 'bottom'
  g.lineJoin = 'round'
  g.lineWidth = Math.max(1.5, 0.14 * px)
  g.strokeStyle = 'rgba(0, 0, 0, 0.55)'
  g.strokeText(text, x + pad, y + h - pad)
  g.shadowColor = 'rgba(0, 0, 0, 0.28)'
  g.shadowBlur = Math.max(4, 0.4 * px)
  g.shadowOffsetY = Math.max(2, Math.round(0.18 * px))
  g.fillStyle = '#fff'
  g.fillText(text, x + pad, y + h - pad)
  g.restore()
}

export async function stitch(id: string, resolution: Resolution): Promise<string> {
  const { nodes } = useReel.getState()
  const group = groupOf(nodes, id)
  if (!group) throw new Error(t('board.stitch.noGroup'))
  const board = group.data.board!
  const cells = cellsOf(nodes, id)
  if (!cells.length) throw new Error(t('board.stitch.noImages'))
  const srcs = cells.map(currentOutput)
  if (!srcs.some(Boolean)) throw new Error(t('board.stitch.nothing'))
  const { cols, rows } = gridOf(cells.length, board)
  const aspect = ratioOf(board.ratio)
  const [cw, ch] = aspect >= 1 ? [Math.round(CELL * aspect), CELL] : [CELL, Math.round(CELL / aspect)]
  const scale = LONG[resolution] / Math.max(cols * cw, rows * ch)
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.floor(cols * cw * scale))
  c.height = Math.max(1, Math.floor(rows * ch * scale))
  const g = c.getContext('2d')!
  g.imageSmoothingQuality = 'high'
  g.fillStyle = FILL
  g.fillRect(0, 0, c.width, c.height)
  g.scale(scale, scale)
  const px = 16 * Math.max(cols, rows) / 2
  for (let i = 0; i < cols * rows; i++) {
    const [x, y] = [(i % cols) * cw, Math.floor(i / cols) * ch]
    const img = srcs[i] ? await loadImage(srcs[i]!).catch(() => null) : null
    if (img) cover(g, img, x, y, cw, ch)
    if (board.numbers) number(g, i + 1, x, y, cw, ch, px)
  }
  const name = t('board.stitch.name', resolution)
  const url = await uploadCanvas(c, `${name}.png`)
  const width = Number(group.style?.width ?? 0)
  const [w, h] = sizeFor(c.width / c.height)
  const at = freeSpot({ x: group.position.x + width + 120, y: group.position.y }, w, h)
  return useReel.getState().addNode('image', at, { outputs: [url], aspect: c.width / c.height, name })
}
