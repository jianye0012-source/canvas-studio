import { useRef, useState } from 'react'

import { moveFolder, moveSubjects, organize, removeFolder } from '../assetFolders'
import { download } from '../../platform/download'
import { t } from '../../platform/i18n'
import { removeSubjects, type Subject } from '../library'
import { ask } from '../../ui/ask'
import { IconFolder } from '../../ui/assetIcons'
import { IconCheck, IconClose, IconDownload, IconPlus, IconTrash, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { useInsertAll } from './AssetMenu'
import { FolderTargets, TagList } from './AssetTargets'

const IconTag = () => stroke(16, <><path d="M3 3.5h6.5l7 7-6 6-7-7z" /><circle cx="7" cy="7.5" r="1.2" /></>)
const IconOrganize = () => stroke(16, <><path d="M3 5h5l1.5 2H17v8.5H3z" /><path d="M7 11h6M10 8.5v5" /></>)

interface Props { items: Subject[]; folders: string[]; total: number; onAll: () => void; onClear: () => void; onExit: () => void }

export function BatchBar({ items, folders, total, onAll, onClear, onExit }: Props) {
  const [pop, setPop] = useState<'move' | 'tags' | null>(null)
  const moveRef = useRef<HTMLButtonElement>(null)
  const tagRef = useRef<HTMLButtonElement>(null)
  const insertAll = useInsertAll()
  const count = items.length + folders.length
  const ids = items.map((s) => s.id)
  const all = count > 0 && count === total
  const remove = async () => {
    if (!(await ask({ title: t('lib.batchDelete'), message: t('lib.batchDeleteAsk', count), confirm: t('shell.delete'), danger: true }))) return
    await removeSubjects(ids)
    for (const f of folders) await removeFolder(f)
    onClear()
  }
  const move = async (target: string | undefined) => {
    setPop(null)
    if (target) await moveSubjects(ids, target)
    for (const f of folders) if (f !== target) await moveFolder(f, target)
    onClear()
  }
  return (
    <div className="cr-lib-batch">
      <button className="cr-drawer-icon" title={t('lib.exitBatch')} onClick={onExit}><IconClose size={16} /></button>
      <button className="cr-lib-batch-all" onClick={all ? onClear : onAll}><i className={`cr-lib-check${all ? ' is-on' : ''}`}>{all && <IconCheck size={12} />}</i>{t('lib.selected', count)}</button>
      <span className="cr-gen-fill" />
      <button className="cr-drawer-icon" title={t('lib.addToCanvas')} disabled={!items.length} onClick={() => insertAll(items)}><IconPlus size={16} /></button>
      <button ref={moveRef} className="cr-drawer-icon" title={t('lib.moveTo')} disabled={!count} onClick={() => setPop('move')}><IconFolder size={16} /></button>
      <button ref={tagRef} className="cr-drawer-icon" title={t('lib.setTags')} disabled={!items.length} onClick={() => setPop('tags')}><IconTag /></button>
      <button className="cr-drawer-icon" title={t('lib.organize')} disabled={!items.length} onClick={() => void organize(ids, t('lib.uncategorized')).then(onClear)}><IconOrganize /></button>
      <button
        className="cr-drawer-icon"
        title={t('lib.download')}
        disabled={!items.length}
        onClick={() => items.forEach((s, i) => setTimeout(() => download(s.image), i * 300))}
      >
        <IconDownload size={16} />
      </button>
      <button className="cr-drawer-icon is-danger" title={t('lib.batchDelete')} disabled={!count} onClick={() => void remove()}><IconTrash size={16} /></button>
      <Popover anchor={moveRef.current} open={pop === 'move'} onClose={() => setPop(null)} className="cr-zoom-menu cr-lib-menu">
        <FolderTargets moving={folders} onPick={(id) => void move(id)} />
      </Popover>
      <Popover anchor={tagRef.current} open={pop === 'tags'} onClose={() => setPop(null)} className="cr-zoom-menu cr-lib-menu">
        <TagList ids={ids} />
      </Popover>
    </div>
  )
}
