import { useReactFlow } from '@xyflow/react'
import { useRef, useState, type ReactNode } from 'react'

import { clearGroup, gridOf, MAX_GRID, RATIOS, setGrid, setRatio, stitch, toggleNumbers, unboard, type Resolution } from '../board'
import { ungroupSelection } from '../commands'
import { childrenOf } from '../derived'
import { arrangeGroup } from '../groupLayout'
import { t } from '../../platform/i18n'
import { useReel, type NodeOf } from '../store'
import { ask } from '../../ui/ask'
import { IconNumbers, IconRatio, IconStitch, IconUnboard, IconUngroup } from './groupIcons'
import { IconChevron, IconChevronRight, IconGrid, IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'

const RES_KEY = 'comfyreel.stitchResolution'

export function Drop({ label, title, children }: { label: ReactNode; title?: string; children: (close: () => void) => ReactNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-nt-btn${open ? ' is-open' : ''}`} title={title} onClick={() => setOpen(!open)}>{label}</button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-group-menu">
        {children(() => setOpen(false))}
      </Popover>
    </>
  )
}

function GridPicker({ onPick }: { onPick: (cols: number, rows: number) => void }) {
  const [hover, setHover] = useState<[number, number] | null>(null)
  return (
    <div className="cr-grid-custom">
      <span className="cr-menu-item">{t('board.custom')}<IconChevronRight /></span>
      <div className="cr-grid-picker" onMouseLeave={() => setHover(null)}>
        <div className="cr-grid-cells" style={{ gridTemplateColumns: `repeat(${MAX_GRID}, 18px)` }}>
          {Array.from({ length: MAX_GRID * MAX_GRID }, (_, i) => {
            const [c, r] = [(i % MAX_GRID) + 1, Math.floor(i / MAX_GRID) + 1]
            const on = hover && c <= hover[0] && r <= hover[1]
            return <button key={i} className={on ? 'is-on' : ''} onMouseEnter={() => setHover([c, r])} onClick={() => onPick(c, r)} />
          })}
        </div>
        <small>{hover ? `${hover[0]}×${hover[1]}` : ' '}</small>
      </div>
    </div>
  )
}

const savedRes = (): Resolution => {
  try { return localStorage.getItem(RES_KEY) === '4k' ? '4k' : '2k' } catch { return '2k' }
}

export function BoardTools({ node }: { node: NodeOf<'group'> }) {
  const rf = useReactFlow()
  const board = node.data.board!
  const count = useReel((s) => childrenOf(s.nodes, node.id).length)
  const { cols, rows } = gridOf(count, board)
  const [res, setRes] = useState(savedRes)
  const [busy, setBusy] = useState(false)
  const fit = () => setTimeout(() => void rf.fitView({ nodes: [{ id: node.id }], duration: 300, padding: 0.2 }), 50)
  const grid = (c: number, r?: number) => { setGrid(node.id, c, r); fit() }
  const clear = async () => {
    if (await ask({ title: t('board.clearTitle'), message: t('board.clearConfirm'), confirm: t('board.clear'), danger: true })) clearGroup(node.id)
  }
  const toNormal = async () => {
    if (!(await ask({ title: t('board.toNormalTitle'), message: t('board.toNormalConfirm') }))) return
    unboard(node.id)
    arrangeGroup(node.id, 'grid')
  }
  const run = async (r: Resolution) => {
    setRes(r)
    try { localStorage.setItem(RES_KEY, r) } catch { }
    setBusy(true)
    toast(t('board.stitch.progress', r))
    try {
      await stitch(node.id, r)
      toast(t('board.stitch.done'))
    } catch (e) {
      toast((e as Error).message, true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <Drop label={<><IconRatio ratio={board.ratio} />{board.ratio}<IconChevron /></>}>
        {(close) => RATIOS.map((r) => (
          <button key={r} className={`cr-menu-item${r === board.ratio ? ' is-active' : ''}`} onClick={() => { close(); setRatio(node.id, r) }}><IconRatio ratio={r} size={14} />{r}</button>
        ))}
      </Drop>
      <Drop title={t('board.gridTip')} label={<><IconGrid />{t('board.grid', cols, rows)}<IconChevron /></>}>
        {(close) => (
          <>
            {[2, 3, 4, 5].map((k) => (
              <button key={k} className={`cr-menu-item${board.cols === k && board.rows === k ? ' is-active' : ''}`} onClick={() => { close(); grid(k, k) }}>{k}×{k}</button>
            ))}
            <div className="cr-menu-sep" />
            <GridPicker onPick={(c, r) => { close(); grid(c, r) }} />
          </>
        )}
      </Drop>
      <span className="cr-nt-sep" />
      <div className="cr-board-stitch">
        <button className="cr-nt-btn" title={t('board.stitch.tip')} disabled={busy} onClick={() => void run(res)}><IconStitch />{t('board.stitch', res)}</button>
        <div className="cr-board-res">
          {(['2k', '4k'] as const).map((r) => <button key={r} className={`cr-menu-item${r === res ? ' is-active' : ''}`} disabled={busy} onClick={() => void run(r)}>{r}</button>)}
        </div>
      </div>
      <button
        className={`cr-nt-btn${board.numbers ? ' is-open' : ''}`}
        title={t(board.numbers ? 'board.hideNumbers' : 'board.showNumbers')}
        onClick={() => toggleNumbers(node.id)}
      >
        <IconNumbers />{t('board.numbers')}
      </button>
      <button className="cr-nt-btn" title={t('board.clearTip')} onClick={() => void clear()}><IconTrash />{t('board.clear')}</button>
      <button className="cr-nt-btn" title={t('board.toNormalTip')} onClick={() => void toNormal()}><IconUnboard />{t('board.toNormal')}</button>
      <span className="cr-nt-sep" />
      <button className="cr-nt-btn" onClick={ungroupSelection}><IconUngroup size={16} />{t('groups.ungroup')}</button>
    </>
  )
}
