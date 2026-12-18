import { useReactFlow } from '@xyflow/react'
import { useState, type ReactNode } from 'react'
import { TopToolbar } from './TopToolbar'

import { makeBoard } from '../board'
import { ungroupSelection } from '../commands'
import { canGenerate } from '../../generation/generate'
import { ARRANGES, arrangeGroup, type Arrange } from '../groupLayout'
import { t } from '../../platform/i18n'
import { useReel, type NodeOf } from '../store'
import { optimizable } from '../../generation/batchOptimize'
import { saveBlob } from '../../platform/download'
import { zip, type ZipEntry } from '../../timeline/zip'
import { downloadable } from '../selectionOps'
import { BatchOptimizeButton } from '../../generation/ui/BatchOptimize'
import { BoardTools, Drop } from './BoardTools'
import { IconArrange, IconBoard, IconLayoutColumn, IconLayoutGrid, IconLayoutRow, IconNumbers, IconPreset, IconUngroup } from './groupIcons'
import { runGroup, runModeOf, stopGroup, useGroupRun } from './groupRun'
import { IconChevron, IconDownload, IconPlay, IconRefresh, IconScissors, IconStop } from '../../ui/icons'
import { attempt } from '../../ui/Toast'
import { groupClips } from '../groupOps'
import { joinGroup } from './MenuExtras'
import { focusNodes } from './viewMoves'
import { PresetDialog } from '../../generation/ui/PresetDialog'

const GROUP_COLORS = ['#f66567', '#ff9f43', '#ffd166', '#5bd68a', '#4ecdc4', '#478eff', '#9b7bff', '#f78fb3']

const ARRANGE_ICONS: Record<Arrange, ReactNode> = { grid: <IconLayoutGrid />, horizontal: <IconLayoutRow />, vertical: <IconLayoutColumn /> }

function GroupTools({ node }: { node: NodeOf<'group'> }) {
  const rf = useReactFlow()
  const [dialog, setDialog] = useState(false)
  const nodes = useReel((s) => s.nodes)
  const members = nodes.filter((n) => n.parentId === node.id).sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
  const runnable = members.filter((n) => !n.data.job && canGenerate(n))
  const running = members.filter((n) => n.data.job)
  const outputs = downloadable(members)
  const progress = useGroupRun((s) => s[node.id])
  const [zipping, setZipping] = useState<{ done: number; stop: boolean } | null>(null)
  const saveAll = async () => {
    if (zipping) return setZipping({ ...zipping, stop: true })
    const job = { done: 0, stop: false }
    setZipping(job)
    const entries: ZipEntry[] = []
    try {
      for (const [i, src] of outputs.entries()) {
        const name = new URL(src, location.origin).searchParams.get('filename') ?? `file-${i + 1}`
        entries.push({ path: `${String(i + 1).padStart(2, '0')}-${name}`, data: new Uint8Array(await (await fetch(src)).arrayBuffer()) })
        let stopped = false
        setZipping((z) => { stopped = !!z?.stop; return z && { ...z, done: i + 1 } })
        if (stopped) return
      }
      saveBlob(zip(entries), `${node.data.name}.zip`)
    } finally {
      setZipping(null)
    }
  }
  const images = members.length > 0 && members.every((n) => n.type === 'image')
  const mode = runModeOf(node)
  const clips = groupClips(nodes, node.id).length
  const toBoard = () => {
    if (!images) return
    makeBoard(node.id)
    setTimeout(() => focusNodes(rf, [node.id]), 50)
  }
  return (
    <>
      <Drop title={t('groups.color')} label={<i className="cr-group-swatch" style={{ background: node.data.color ?? 'transparent' }} />}>
        {(close) => (
          <div className="cr-group-colors">
            {GROUP_COLORS.map((c) => (
              <button
                key={c}
                className={c === node.data.color ? 'is-active' : ''}
                style={{ background: c }}
                onClick={() => { close(); useReel.getState().patch(node.id, { color: c === node.data.color ? undefined : c }) }}
              />
            ))}
          </div>
        )}
      </Drop>
      <Drop title={t('groups.layout')} label={<><IconArrange /><IconChevron /></>}>
        {(close) => ARRANGES.map((m) => <button key={m} className="cr-menu-item" onClick={() => { close(); arrangeGroup(node.id, m) }}>{ARRANGE_ICONS[m]}{t(`groups.layout.${m}`)}</button>)}
      </Drop>
      <span className="cr-nt-sep" />
      {running.length
        ? <button className="cr-nt-btn is-stop" onClick={() => void stopGroup(mode, running)}><IconStop />{t('groups.stop')}{progress && ` ${progress.done}/${progress.total}`}</button>
        : (
          <button className="cr-nt-btn" disabled={!runnable.length} onClick={() => void runGroup(mode, members, node.id)}>
            {mode === 'run' ? <IconPlay /> : <IconRefresh />}{t(mode === 'run' ? 'groups.run' : 'groups.regenerate')}
          </button>
        )}
      {members.filter(optimizable).length > 1 && <BatchOptimizeButton nodes={members} />}
      <button className="cr-nt-btn" onClick={() => setDialog(true)}><IconPreset size={16} />{t(node.data.preset ? 'presets.updateMine' : 'presets.addMine')}</button>
      {dialog && <PresetDialog groupId={node.id} current={node.data.preset} onClose={() => setDialog(false)} />}
      {mode === 'shots' && (
        <button
          className={`cr-nt-btn${node.data.shotNumbers ? ' is-open' : ''}`}
          title={t(node.data.shotNumbers ? 'board.hideNumbers' : 'board.showNumbers')}
          onClick={() => useReel.getState().patch(node.id, { shotNumbers: !node.data.shotNumbers })}
        ><IconNumbers />{t('board.numbers')}</button>
      )}
      {!node.data.scriptRef && (
        <button
          className={`cr-nt-btn${images ? '' : ' is-off'}`}
          title={images ? undefined : t('groups.needImages')}
          aria-disabled={!images}
          onClick={toBoard}
        ><IconBoard size={16} />{t('groups.toBoard')}</button>
      )}
      {clips > 1 && <button className="cr-nt-btn" title={t('groupOps.join', clips)} onClick={() => attempt(joinGroup(node.id))}><IconScissors size={16} />{t('groupOps.joinShort')}</button>}
      <button className="cr-nt-btn" onClick={ungroupSelection}><IconUngroup size={16} />{t('groups.ungroup')}</button>
      <span className="cr-nt-sep" />
      <button
        className="cr-nt-btn"
        title={t(outputs.length ? 'groups.download' : 'groups.noDownload')}
        aria-label={t('groups.download')}
        disabled={!outputs.length}
        onClick={() => attempt(saveAll())}
      >{zipping ? <><IconStop />{`${zipping.done}/${outputs.length}`}</> : <IconDownload size={18} />}</button>
    </>
  )
}

export function GroupToolbar({ node }: { node: NodeOf<'group'> }) {
  return (
    <TopToolbar nodeId={node.id} offset={node.data.board ? 40 : 12} isVisible style={{ zIndex: 1001 }} className="cr-nt nodrag nopan nowheel">
      {node.data.board ? <BoardTools node={node} /> : <GroupTools node={node} />}
    </TopToolbar>
  )
}
