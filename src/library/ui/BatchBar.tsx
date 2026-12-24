import { useRef, useState } from 'react'

import { useBot } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { canMoveFolder, removeAssetFolders, moveAssetFolder, tagLabel, tagList, useAssetLibrary } from '../assetLibrary'
import { moveAssets, removeAssets, retagAssets, useAssets } from '../assets'
import { assetsUnder, groupNameOf, topFolders } from '../assetTree'
import { ask } from '../../ui/ask'
import { IconFolder } from '../../ui/assetIcons'
import { IconCheck, IconChevron, IconClose, IconDownload, IconPlus, IconTrash, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { useUi } from '../../canvas/ui/uiState'
import { ApplyButton } from './ApplyButton'
import { downloadAssets, toAgent, useToCanvas } from './assetActions'
import { FolderTargets } from './AssetTargets'

const IconTag = () => stroke(16, <><path d="M3 3.5h6.5l7 7-6 6-7-7z" /><circle cx="7" cy="7.5" r="1.2" /></>)

interface Props { picked: string[]; ticked: string[]; all: boolean; onAll: () => void; onClear: () => void; onExit: () => void; onApplied?: () => void }

export function BatchBar({ picked, ticked, all, onAll, onClear, onExit, onApplied }: Props) {
  const [pop, setPop] = useState<'add' | 'move' | 'tag' | null>(null)
  const addRef = useRef<HTMLButtonElement>(null)
  const moveRef = useRef<HTMLButtonElement>(null)
  const tagRef = useRef<HTMLButtonElement>(null)
  const agent = useBot((s) => s.enabled !== false)
  const reference = useUi((s) => !!s.pickTo && s.pickTo !== 'agent')
  const assets = useAssets((s) => s.assets)
  const folders = useAssetLibrary((s) => s.folders)
  const toCanvas = useToCanvas()
  const chosen = assets.filter((a) => picked.includes(a.id))
  const tops = topFolders(ticked, folders)
  const count = picked.length + ticked.length
  const remove = async () => {
    const n = picked.length + tops.length
    const asked = onApplied
      ? { title: t('massets.batchDelete'), message: t('massets.batchDeleteAsk', n) }
      : { title: t('massets.deleteTitle'), message: t('massets.deleteManyAsk', n) }
    if (!(await ask({ ...asked, confirm: t('massets.delete'), danger: true }))) return
    await removeAssets(picked)
    if (tops.length) await removeAssetFolders(tops)
    toast(t('massets.deleted'))
    onExit()
  }
  const move = async (to: string | undefined) => {
    setPop(null)
    if (tops.some((id) => !canMoveFolder(id, to))) return toast(t('massets.moveIntoSelf'), true)
    const inside = new Set(tops.flatMap((id) => assetsUnder(id, assets, folders).map((a) => a.id)))
    for (const id of tops) await moveAssetFolder(id, to)
    await moveAssets(picked.filter((id) => !inside.has(id)), to)
    toast(t('massets.moved'))
    onExit()
  }
  const retag = async (tag: string) => {
    setPop(null)
    await retagAssets(picked, tag)
    toast(t('massets.tagUpdated'))
    onExit()
  }
  const add = (canvas: boolean) => {
    setPop(null)
    if (canvas) toCanvas(chosen, { group: groupNameOf(picked, ticked, assets, folders) })
    else toAgent(chosen)
    onExit()
    onApplied?.()
  }
  return (
    <div className={`cr-lib-batch${onApplied ? ' is-library' : ''}`}>
      <button className="cr-drawer-icon" title={t('massets.exitBatch')} onClick={onExit}><IconClose size={16} /></button>
      <button className="cr-lib-batch-all" title={t('massets.selectAll')} onClick={all ? onClear : onAll}>
        <i className={`cr-lib-check${count ? ' is-on' : ''}`}>{all ? <IconCheck size={12} /> : count > 0 && '–'}</i>{t('massets.selectedCount', count)}
      </button>
      <span className="cr-gen-fill" />
      {!onApplied && (
        <button ref={addRef} className="cr-drawer-icon cr-lib-batch-add" title={t('massets.addTo')} disabled={!count} onClick={() => setPop('add')}>
          <IconPlus size={16} /><IconChevron size={10} />
        </button>
      )}
      {!reference && (
        <>
          <button ref={moveRef} className="cr-drawer-icon" title={t('massets.moveTo')} disabled={!count} onClick={() => setPop('move')}><IconFolder size={16} /></button>
          {onApplied && <button ref={tagRef} className="cr-drawer-icon" title={t('massets.editTag')} disabled={!picked.length} onClick={() => setPop('tag')}><IconTag /></button>}
          <button className="cr-drawer-icon" title={t('massets.downloadLocal')} disabled={!count} onClick={() => downloadAssets(chosen)}><IconDownload size={16} /></button>
          <button className="cr-drawer-icon is-danger" title={t('massets.delete')} disabled={!count} onClick={() => void remove()}><IconTrash size={16} /></button>
        </>
      )}
      {onApplied && <ApplyButton className="cr-hist-act is-primary cr-lib-batch-apply" disabled={!count} onCanvas={() => add(true)} onAgent={() => add(false)} />}
      <Popover anchor={addRef.current} open={pop === 'add'} onClose={() => setPop(null)} className="cr-zoom-menu cr-lib-menu">
        {agent && <button onClick={() => add(false)}>{t('massets.toAgent')}</button>}
        <button onClick={() => add(true)}>{t('massets.toCanvas')}</button>
      </Popover>
      <Popover anchor={moveRef.current} open={pop === 'move'} onClose={() => setPop(null)} className="cr-zoom-menu cr-lib-menu">
        <FolderTargets disabled={(to) => tops.some((id) => !canMoveFolder(id, to))} onPick={(to) => void move(to)} />
      </Popover>
      <Popover anchor={tagRef.current} open={pop === 'tag'} onClose={() => setPop(null)} className="cr-zoom-menu cr-lib-menu">
        <div className="cr-lib-menu-head">{t('massets.pickTag')}</div>
        {tagList().map((tag) => <button key={tag} onClick={() => void retag(tag)}>{tagLabel(tag)}</button>)}
      </Popover>
    </div>
  )
}
