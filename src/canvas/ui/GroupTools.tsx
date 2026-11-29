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
import { download } from '../../platform/download'
import { BatchOptimizeButton } from '../../generation/ui/BatchOptimize'
import { BoardTools, Drop } from './BoardTools'
import { IconArrange, IconBoard, IconLayoutColumn, IconLayoutGrid, IconLayoutRow, IconNumbers, IconPreset, IconUngroup } from './groupIcons'
import { runGroup, runModeOf, stopGroup } from './groupRun'
import { IconChevron, IconDownload, IconPlay, IconRefresh, IconScissors, IconStop } from '../../ui/icons'
import { attempt } from '../../ui/Toast'
import { groupClips } from '../groupOps'
import { joinGroup } from './MenuExtras'
import { PresetDialog } from '../../generation/ui/PresetDialog'

const ARRANGE_ICONS: Record<Arrange, ReactNode> = { grid: <IconLayoutGrid />, horizontal: <IconLayoutRow />, vertical: <IconLayoutColumn /> }

function GroupTools({ node }: { node: NodeOf<'group'> }) {
  const rf = useReactFlow()
  const [dialog, setDialog] = useState(false)
  const nodes = useReel((s) => s.nodes)
  const members = nodes.filter((n) => n.parentId === node.id).sort((a, b) => a.position.y - b.position.y || a.position.x - b.position.x)
  const runnable = members.filter((n) => !n.data.job && canGenerate(n))
  const running = members.filter((n) => n.data.job)
  const outputs = members.flatMap((n) => (n.type === 'text' || n.type === 'script' ? [] : n.data.outputs.slice(0, 1)))
  const images = members.length > 0 && members.every((n) => n.type === 'image')
  const mode = runModeOf(node)
  const clips = groupClips(nodes, node.id).length
  const toBoard = () => {
    if (!images) return
    makeBoard(node.id)
    setTimeout(() => void rf.fitView({ nodes: [{ id: node.id }], duration: 300, padding: 0.2 }), 50)
  }
  return (
    <>
      <Drop title={t('groups.layout')} label={<><IconArrange /><IconChevron /></>}>
        {(close) => ARRANGES.map((m) => <button key={m} className="cr-menu-item" onClick={() => { close(); arrangeGroup(node.id, m) }}>{ARRANGE_ICONS[m]}{t(`groups.layout.${m}`)}</button>)}
      </Drop>
      <span className="cr-nt-sep" />
      {running.length
        ? <button className="cr-nt-btn is-stop" onClick={() => void stopGroup(running)}><IconStop />{t('groups.stop')}</button>
        : (
          <button className="cr-nt-btn" disabled={!runnable.length} onClick={() => void runGroup(mode, members)}>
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
        onClick={() => outputs.forEach((src, i) => setTimeout(() => download(src), i * 300))}
      ><IconDownload size={18} /></button>
    </>
  )
}

export function GroupToolbar({ node }: { node: NodeOf<'group'> }) {
  return (
    <TopToolbar nodeId={node.id} offset={node.data.board ? 40 : 12} isVisible className="cr-nt nodrag nopan nowheel">
      {node.data.board ? <BoardTools node={node} /> : <GroupTools node={node} />}
    </TopToolbar>
  )
}
