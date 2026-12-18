import { useReactFlow } from '@xyflow/react'
import { useEffect, useRef, useState } from 'react'

import { assetGroups } from '../entityRefs'
import { t } from '../../platform/i18n'
import { castVoice, loadVoices, useVoices } from '../../library/library'
import { defaultSettings } from '../../generation/settings'
import type { Asset, AssetKind } from '../script'
import { isMedia, useReel, type NodeOf } from '../../canvas/store'
import { focusNodes } from '../../canvas/ui/viewMoves'
import { VoiceDialog, voiceLabel } from '../../audio/ui/VoiceDialog'
import { IconAudio, IconCheck, IconLink, IconMore, IconPlus } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { MenuList, useAssetActions } from './AssetActions'
import { BatchDialog } from './AssetBatch'
import { AddAssetDialog } from './AssetDialogs'
import { newAsset, saveAsset } from '../assetOps'
import { AssetPanel } from './AssetPanel'
import { assetImage, assetImageNode } from '../stages'

interface Adding { kind: AssetKind; asset: Asset }

function AssetCard({ node, kind, asset, onEdit, onJump }: { node: NodeOf<'script'>; kind: AssetKind; asset: Asset; onEdit: () => void; onJump: (id: string) => void }) {
  const nodes = useReel((s) => s.nodes)
  const ref = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const [voicing, setVoicing] = useState(false)
  const voices = useVoices((v) => v.voices)
  const { items, dialogs } = useAssetActions(node, kind, asset, onJump)
  const bound = assetImageNode(nodes, node.id, asset.id)
  const cast = castVoice(asset, isMedia(bound) ? bound.data.subject : undefined, voices)
  const voiced = !!(cast.voice || cast.voiceRef)
  const linked = voiced && !asset.voice && !asset.voiceRef
  const image = assetImage(nodes, node.id, asset.id)
  const edit = (part: Partial<Asset>) => saveAsset(node.id, kind, { ...asset, ...part })
  return (
    <div className={`cr-sc-acard is-${kind}`} onContextMenu={(e) => { if (!e.currentTarget.contains(e.target as Node)) return; e.preventDefault(); setMenu(true) }}>
      <div className="cr-sc-athumb" role="button" tabIndex={0} onClick={onEdit} onKeyDown={(e) => { if (e.key === 'Enter') onEdit() }}>
        {image ? <img src={image} draggable={false} /> : <span>{t(bound?.data.job ? 'shots.generating' : 'shots.pendingImage')}</span>}
        {bound?.data.job && <i className="cr-spinner" />}
        <button ref={ref} className="cr-sc-amenu" title={t('shots.assetMenu')} onClick={(e) => { e.stopPropagation(); setMenu(true) }}><IconMore /></button>
      </div>
      <b className="cr-ae-cardname" title={asset.name} onClick={onEdit}>{asset.name || t('shots.unnamed')}</b>
      <p className="cr-ae-carddesc" title={asset.description} onClick={onEdit}>{asset.description || t('shots.describeAsset')}</p>
      {kind === 'character' && (
        <button className={`cr-sc-avoice${voiced ? ' is-set' : ''}`} title={linked ? t('voicelink.fromLibrary', bound!.data.name) : t('shots.voiceTip')} onClick={() => setVoicing(true)}>
          {linked ? <IconLink size={14} /> : <IconAudio size={14} />}<span>{voiced ? voiceLabel(cast) : t('shots.voicePick')}</span>
        </button>
      )}
      {voicing && <VoiceDialog value={voiced ? cast : { voice: defaultSettings('audio').voice }} onPick={(v) => edit({ voice: v.voice, voiceRef: v.voiceRef })} onClose={() => setVoicing(false)} />}
      <Popover anchor={ref.current} open={menu} onClose={() => setMenu(false)} placement="bottom" className="cr-sc-pop cr-sc-menu">
        <MenuList items={items} onPick={() => setMenu(false)} />
      </Popover>
      {dialogs}
    </div>
  )
}

export function AssetView({ node, onNext, onClose }: { node: NodeOf<'script'>; onNext: () => void; onClose: () => void }) {
  const nodes = useReel((s) => s.nodes)
  const rf = useReactFlow()
  const [adding, setAdding] = useState<Adding | null>(null)
  const [editing, setEditing] = useState<string | null>(null)
  const [batch, setBatch] = useState(false)
  const script = node.data.script!
  const all = assetGroups(script).flatMap(([, list]) => list)
  const missing = all.filter((a) => !assetImage(nodes, node.id, a.id)).length
  const open = assetGroups(script).flatMap(([kind, list]) => list.filter((a) => a.id === editing).map((asset) => ({ kind, asset })))[0]
  useEffect(() => { void loadVoices() }, [])

  const jump = (id: string) => {
    const { nodes: list, edges, setGraph } = useReel.getState()
    setGraph(list.map((n) => ({ ...n, selected: n.id === id })), edges)
    onClose()
    setTimeout(() => focusNodes(rf, [id]), 50)
  }

  return (
    <div className="cr-sc-assets">
      <div className="cr-sc-assets-body">
        {script.style.trim() && <div className="cr-sc-gstyle"><em>{t('p2.globalStyle')}</em><span>{script.style.trim()}</span></div>}
        {assetGroups(script).map(([kind, list]) => (
          <section key={kind}>
            <h4>{t(`shots.kind.${kind}`)}</h4>
            <div className="cr-sc-cards">
              {list.map((a) => <AssetCard key={a.id} node={node} kind={kind} asset={a} onEdit={() => setEditing(a.id)} onJump={jump} />)}
              <button className="cr-sc-new" title={t('shots.addKind', t(`shots.kind.${kind}`))} onClick={() => setAdding({ kind, asset: newAsset(kind) })}>
                <IconPlus size={22} /><span>{t('shots.add')}</span>
              </button>
            </div>
          </section>
        ))}
      </div>
      <footer className="cr-sc-foot cr-sc-assets-foot">
        <span className={`cr-sc-note${missing ? ' is-warn' : ''}`}>
          {missing ? <i>!</i> : <IconCheck size={14} />}
          {!all.length ? t('shots.assetsEmpty') : missing ? t('shots.assetsMissingHint', missing) : t('shots.assetsDone')}
        </span>
        <span className="cr-gen-fill" />
        {all.length > 0 && <button className={missing ? 'cr-sc-cta' : 'cr-sc-ghost'} onClick={() => setBatch(true)}>{t('shots.generateAll')}</button>}
        <button className={missing ? 'cr-sc-ghost' : 'cr-sc-cta'} onClick={onNext}>{t('shots.next.prompts')}</button>
      </footer>
      {adding && <AddAssetDialog node={node} kind={adding.kind} asset={adding.asset} fresh onClose={() => setAdding(null)} />}
      {open && <AssetPanel key={open.asset.id} node={node} kind={open.kind} asset={open.asset} onJump={jump} onClose={() => setEditing(null)} />}
      {batch && <BatchDialog node={node} script={script} onClose={() => setBatch(false)} />}
    </div>
  )
}
