import { useReactFlow } from '@xyflow/react'
import { useState } from 'react'

import { addFolder, depthOf, KIND_FOLDERS, locationOf, moveFolder, moveSubjects, removeFolder } from '../assetFolders'
import { download } from '../../platform/download'
import { t } from '../../platform/i18n'
import { removeSubject, useLibrary, type Subject, type SubjectKind } from '../library'
import { ask, confirmDelete } from '../../ui/ask'
import { IconBack, IconChevronRight } from '../../ui/icons'
import { insertSubject } from './LibraryPanels'
import { Popover } from '../../ui/Popover'
import { FolderTargets, TagList } from './AssetTargets'

export type MenuTarget = { subject: Subject } | { folder: string; name: string }

export function useInsertAll() {
  const rf = useReactFlow()
  return (list: Subject[]) => {
    const center = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
    list.forEach((s) => insertSubject(s, center))
  }
}

interface Props {
  target: MenuTarget
  anchor: HTMLElement
  onClose: () => void
  onRename: () => void
  onEdit: (s: Subject) => void
  onSubfolder: (id: string) => void
}

export function AssetMenu({ target, anchor, onClose, onRename, onEdit, onSubfolder }: Props) {
  const [page, setPage] = useState<'main' | 'move' | 'tags'>('main')
  const insertAll = useInsertAll()
  const subjects = useLibrary((s) => s.subjects)
  const done = (fn: () => unknown) => () => { onClose(); void fn() }
  const sub = (label: string, next: 'move' | 'tags') => <button onClick={() => setPage(next)}>{label}<IconChevronRight size={12} /></button>
  const back = <button className="cr-lib-menu-back" onClick={() => setPage('main')}><IconBack size={14} />{t('lib.back')}</button>

  if ('subject' in target) {
    const s = target.subject
    return (
      <Popover anchor={anchor} open onClose={onClose} placement="bottom" className="cr-zoom-menu cr-lib-menu">
        {page === 'move' ? <>{back}<FolderTargets onPick={(id) => { onClose(); void moveSubjects([s.id], id!) }} /></>
          : page === 'tags' ? <>{back}<TagList ids={[s.id]} /></>
            : (
              <>
                <button onClick={done(() => insertAll([s]))}>{t('lib.addToCanvas')}</button>
                <button onClick={done(() => onEdit(s))}>{t('subj.edit')}</button>
                {sub(t('lib.moveTo'), 'move')}
                {sub(t('lib.setTags'), 'tags')}
                <div className="cr-menu-sep" />
                <button onClick={done(() => download(s.image))}>{t('lib.download')}</button>
                <button onClick={done(onRename)}>{t('home.rename')}</button>
                <button className="is-danger" onClick={done(async () => { if (await confirmDelete(s.name)) await removeSubject(s.id) })}>{t('home.delete')}</button>
              </>
            )}
      </Popover>
    )
  }

  const id = target.folder
  const builtin = KIND_FOLDERS.includes(id as SubjectKind)
  const inside = subjects.filter((s) => locationOf(s) === id)
  const subfolder = async () => onSubfolder(await addFolder(t('lib.newFolder'), id))
  return (
    <Popover anchor={anchor} open onClose={onClose} placement="bottom" className="cr-zoom-menu cr-lib-menu">
      {page === 'move' ? <>{back}<FolderTargets moving={[id]} onPick={(parent) => { onClose(); void moveFolder(id, parent) }} /></> : (
        <>
          <button disabled={!inside.length} onClick={done(() => insertAll(inside))}>{t('lib.addToCanvas')}</button>
          {depthOf(id) === 1 && <button onClick={done(subfolder)}>{t('lib.newSubfolder')}</button>}
          {!builtin && sub(t('lib.moveTo'), 'move')}
          <button disabled={!inside.length} onClick={done(() => inside.forEach((s, i) => setTimeout(() => download(s.image), i * 300)))}>{t('lib.download')}</button>
          {!builtin && <button onClick={done(onRename)}>{t('home.rename')}</button>}
          {!builtin && (
            <button
              className="is-danger"
              onClick={done(async () => {
                if (await ask({ title: t('lib.deleteFolder'), message: t('lib.deleteFolderHint'), confirm: t('shell.delete'), danger: true })) await removeFolder(id)
              })}
            >{t('home.delete')}</button>
          )}
        </>
      )}
    </Popover>
  )
}
