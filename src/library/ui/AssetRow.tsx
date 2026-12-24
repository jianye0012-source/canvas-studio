import type { DragEvent, MouseEvent, ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { NAME_MAX } from '../assets'
import type { Check, Entry } from '../assetTree'
import { IconCheck, IconChevron, IconMore } from '../../ui/icons'
import { AssetThumb } from './AssetThumb'
import { FolderGlyph } from './folderIcons'

export const INDENT = 24

export function NameInput({ value, max = NAME_MAX, onDone }: { value: string; max?: number; onDone: (name: string | null) => void }) {
  return (
    <input
      className="cr-tree-rename"
      autoFocus
      defaultValue={value}
      maxLength={max}
      onClick={(e) => e.stopPropagation()}
      onFocus={(e) => e.target.select()}
      onBlur={(e) => onDone(e.target.value.trim() || null)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur()
        if (e.key === 'Escape') { e.stopPropagation(); e.currentTarget.value = ''; e.currentTarget.blur() }
      }}
    />
  )
}

interface Props {
  entry: Entry
  depth: number
  expanded?: boolean
  trail?: string
  batch: boolean
  check: Check
  renaming: boolean
  over: boolean
  onClick: (e: MouseEvent<HTMLElement>) => void
  onRename: (name: string | null) => void
  onRenameStart: () => void
  onPick: () => void
  onMore: (anchor: HTMLElement) => void
  onDragStart: (e: DragEvent) => void
  drop?: { onDragOver: (e: DragEvent) => void; onDragLeave: () => void; onDrop: (e: DragEvent) => void }
  children?: ReactNode
}

export function AssetRow({ entry, depth, expanded, trail, batch, check, renaming, over, onClick, onRename, onRenameStart, onPick, onMore, onDragStart, drop, children }: Props) {
  const { asset, folder } = entry
  const name = (asset ?? folder).name
  return (
    <div data-asset-folder={folder?.id} data-asset-id={asset?.id}>
      <div className={`cr-tree-row cr-asset-row${over ? ' is-over' : ''}`} style={{ paddingLeft: depth * INDENT }} {...drop}>
        {folder ? <span className="cr-tree-twist" aria-expanded={expanded}><span className={expanded ? '' : 'is-closed'}><IconChevron /></span></span> : <span className="cr-tree-twist" />}
        <button className="cr-tree-main" title={asset && !batch ? t('massets.dragHint') : undefined} draggable={!batch && !renaming} onDragStart={onDragStart} onClick={onClick}>
          {folder ? <FolderGlyph icon={folder.cover} size={36} /> : <AssetThumb asset={asset} size={32} />}
          {renaming ? <NameInput value={name} onDone={onRename} /> : (
            <span className="cr-asset-label">
              <span className="cr-tree-name" title={t('massets.renameHint')} onDoubleClick={(e) => { e.stopPropagation(); if (!batch) onRenameStart() }}>{name || t('massets.unnamed')}</span>
              {trail && <small>{trail}</small>}
            </span>
          )}
        </button>
        {batch && (
          <button className="cr-lib-pick" role="checkbox" aria-checked={check === 'some' ? 'mixed' : check === 'checked'} onClick={onPick}>
            <i className={`cr-lib-check${check !== 'none' ? ' is-on' : ''}`}>{check === 'checked' ? <IconCheck size={12} /> : check === 'some' && '–'}</i>
          </button>
        )}
        {!batch && !renaming && (
          <span className="cr-tree-acts">
            <button title={t('massets.moreActions')} onClick={(e) => { e.stopPropagation(); onMore(e.currentTarget) }}><IconMore size={14} /></button>
          </span>
        )}
      </div>
      {children}
    </div>
  )
}
