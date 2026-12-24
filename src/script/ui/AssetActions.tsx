import { useState, type ReactNode } from 'react'

import { unbindAsset } from '../assetGen'
import { t } from '../../platform/i18n'
import { draftOf, NAME_MAX } from '../../library/assets'
import { openSaveAsset } from '../../library/ui/AssetDialogs'
import type { Asset, AssetKind } from '../script'
import { isMedia, useReel, type NodeOf } from '../../canvas/store'
import { toast } from '../../ui/Toast'
import { AddAssetDialog, type Tab } from './AssetDialogs'
import { DeleteDialog, MergeDialog, roleOf, SplitDialog } from './AssetEdit'
import { deleteAsset, referencing, saveAsset } from '../assetOps'
import { assetImage, assetImageNode } from '../stages'

type Open = { tab: Tab } | 'delete' | 'merge' | 'split' | null

export interface Item { label: string; act: () => void; off?: boolean; danger?: boolean }

export function useAssetActions(node: NodeOf<'script'>, kind: AssetKind, asset: Asset, onJump: (id: string) => void): { items: Item[]; dialogs: ReactNode } {
  const nodes = useReel((s) => s.nodes)
  const [open, setOpen] = useState<Open>(null)
  const script = node.data.script!
  const bound = assetImageNode(nodes, node.id, asset.id)
  const image = assetImage(nodes, node.id, asset.id)
  const role = roleOf(kind)
  const close = () => setOpen(null)
  const remove = () => {
    if (referencing(script, kind, asset).length || script.shots.some((s) => s.plot.trim())) return setOpen('delete')
    deleteAsset(node.id, kind, asset, true)
    toast(t('assetedit.deleted', role, asset.name))
  }
  const items: Item[] = [
    { label: t(image ? 'assetedit.replaceImage' : 'assetedit.selectImage'), act: () => setOpen({ tab: 'canvas' }) },
    { label: t('assetedit.aiGenerate', role), act: () => setOpen({ tab: 'ai' }) },
    { label: t('shots.jump'), act: () => onJump(bound!.id), off: !bound },
    { label: t('shots.clearImage'), act: () => unbindAsset(node.id, asset.id), off: !bound },
    { label: t('shots.saveSubject'), act: () => { const d = draftOf(bound!); openSaveAsset([{ ...d, name: (asset.name.trim() || d.name).slice(0, NAME_MAX) }]) }, off: !image },
    ...(kind === 'character' && isMedia(bound) && bound.data.subject?.voice
      ? [{ label: t('voicelink.useLibrary'), act: () => saveAsset(node.id, kind, { ...asset, voice: undefined, voiceRef: undefined }), off: !asset.voice && !asset.voiceRef }]
      : []),
    { label: t('assetedit.merge'), act: () => setOpen('merge') },
    { label: t('assetedit.split'), act: () => setOpen('split') },
    { label: t('shots.remove'), act: remove, danger: true },
  ]
  const props = { nodeId: node.id, script, kind, asset, onClose: close }
  const dialogs = (
    <>
      {open && typeof open === 'object' && <AddAssetDialog node={node} kind={kind} asset={asset} fresh={false} start={open.tab} onClose={close} />}
      {open === 'delete' && <DeleteDialog {...props} />}
      {open === 'merge' && <MergeDialog {...props} />}
      {open === 'split' && <SplitDialog {...props} />}
    </>
  )
  return { items, dialogs }
}

export function MenuList({ items, onPick }: { items: Item[]; onPick: () => void }) {
  return (
    <>
      {items.map((it) => (
        <button key={it.label} className={it.danger ? 'is-danger' : ''} disabled={it.off} onClick={() => { onPick(); it.act() }}>{it.label}</button>
      ))}
    </>
  )
}
