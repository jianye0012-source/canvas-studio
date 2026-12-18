import type { ReactNode } from 'react'

import { duplicate, groupSelection } from '../commands'
import { ARRANGES, arrangeSelection, type Arrange } from '../groupLayout'
import type { Kind } from '../../generation/models'
import { t } from '../../platform/i18n'
import { attempt } from '../../ui/Toast'
import { downloadable, downloadAll, generateFrom, savable } from '../selectionOps'
import type { ReelNode } from '../store'
import { Drop } from './BoardTools'
import { IconArrange, IconBoard, IconLayoutColumn, IconLayoutGrid, IconLayoutRow } from './groupIcons'
import { mergeSelected, saveSelection } from './MenuExtras'
import { boardable, boardSelection } from '../groupOps'
import { IconChevron, IconCopy, IconDownload, IconPlus, KIND_ICONS } from '../../ui/icons'

const ARRANGE_ICONS: Record<Arrange, ReactNode> = { grid: <IconLayoutGrid />, horizontal: <IconLayoutRow />, vertical: <IconLayoutColumn /> }

const FROM: Kind[] = ['text', 'image', 'video', 'audio']

export function SelectionTools({ nodes }: { nodes: ReelNode[] }) {
  const loose = nodes.filter((n) => n.type !== 'group')
  const groups = nodes.length - loose.length
  const files = downloadable(nodes).length
  return (
    <>
      <Drop title={t('groups.layout')} label={<><IconArrange /><IconChevron /></>}>
        {(close) => ARRANGES.map((m) => <button key={m} className="cr-menu-item" onClick={() => { close(); arrangeSelection(m) }}>{ARRANGE_ICONS[m]}{t(`groups.layout.${m}`)}</button>)}
      </Drop>
      <span className="cr-nt-sep" />
      {loose.length > 0 && (
        <Drop title={t('selectionOps.generateTip')} label={<><IconPlus size={16} />{t('selectionOps.new')}<IconChevron /></>}>
          {(close) => FROM.map((kind) => {
            const Icon = KIND_ICONS[kind]
            return <button key={kind} className="cr-menu-item" onClick={() => { close(); generateFrom(kind, loose) }}><Icon size={14} />{t(`node.${kind}`)}</button>
          })}
        </Drop>
      )}
      <button className="cr-nt-btn" title={t('selection.copyHint')} onClick={() => duplicate()}><IconCopy />{t('selection.copy')}</button>
      {loose.length > 1 && <button className="cr-nt-btn" onClick={groupSelection}><KIND_ICONS.group size={16} />{t('context.group')}</button>}
      {loose.length > 1 && !groups && (
        <button className="cr-nt-btn" disabled={!boardable(nodes)} title={t('groupOps.boardTip')} onClick={() => boardSelection()}><IconBoard size={16} />{t('groupOps.board')}</button>
      )}
      {groups > 1 && <button className="cr-nt-btn" title={t('groupOps.mergeTip')} onClick={mergeSelected}><KIND_ICONS.group size={16} />{t('groupOps.merge')}</button>}
      {savable(nodes).length > 0 && <button className="cr-nt-btn" onClick={() => attempt(saveSelection(nodes))}>{t('selectionOps.save')}</button>}
      {files > 0 && (
        <button className="cr-nt-btn" title={t('selectionOps.download', files)} aria-label={t('selectionOps.download', files)} onClick={() => downloadAll(nodes)}>
          <IconDownload size={18} />
        </button>
      )}
    </>
  )
}
