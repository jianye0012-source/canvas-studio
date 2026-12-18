import { useEffect, useState } from 'react'

import { bindAsset, regenerateAsset, upstreamAsset } from '../assetGen'
import { t } from '../../platform/i18n'
import { loadSubjects, subjectLink, useLibrary, type Subject, type SubjectLink } from '../../library/library'
import { recentFirst } from '../../library/recent'
import { assetRef, type Asset, type AssetKind } from '../script'
import { currentOutput, kindNode, useReel, type NodeOf, type ReelNode } from '../../canvas/store'
import { pickFiles } from '../../ui/files'
import { IconUpload } from '../../ui/icons'
import { saveAsset } from '../assetOps'
import { assetSetup } from '../assetSetup'
import { AssetSettings } from './AssetSettings'
import { Check, Modal } from './Modal'
import '../../styles/script.css'

const TABS = ['ai', 'canvas', 'upload', 'library'] as const

export type Tab = (typeof TABS)[number]

const live = (nodeId: string) => kindNode(nodeId, 'script')!

interface AddProps { node: NodeOf<'script'>; kind: AssetKind; asset: Asset; fresh: boolean; start?: Tab; onClose: () => void }

export function AddAssetDialog({ node, kind, asset, fresh, start = 'ai', onClose }: AddProps) {
  const nodes = useReel((s) => s.nodes)
  const subjects = useLibrary((s) => s.subjects)
  const [tab, setTab] = useState<Tab>(start)
  const [name, setName] = useState(asset.name)
  const [description, setDescription] = useState(asset.description)
  const [sync, setSync] = useState(true)
  const [setup, setSetup] = useState(assetSetup)
  const kindName = t(`shots.kind.${kind}`)

  useEffect(() => { void loadSubjects() }, [])

  const target = (part: Partial<Asset>): Asset => {
    const next = { ...asset, name: name.trim(), description: description.trim(), ...part }
    saveAsset(node.id, kind, next)
    return next
  }

  const generate = () => {
    const prompt = description.trim()
    const a = fresh || sync ? target({}) : asset
    void regenerateAsset(live(node.id), { kind, asset: a, prompt }, setup)
    onClose()
  }

  const bindNode = (n: ReelNode) => {
    const a = target({ name: name.trim() || n.data.name })
    bindAsset(node.id, a.id, n.id)
    onClose()
  }

  const place = (image: string, part: Partial<Asset>, subject?: SubjectLink) => {
    const a = target(part)
    upstreamAsset(live(node.id), { kind, asset: a, prompt: a.description }, assetSetup(), [image], subject)
    onClose()
  }

  const pickSubject = (s: Subject) => place(s.image, { name: name.trim() || s.name, description: description.trim() || s.description }, subjectLink(s))

  const upload = async () => {
    const [file] = await pickFiles('image/*', false)
    if (file) place(file.url, {})
  }

  const current = assetRef(node.id, asset.id)
  const images = nodes.filter((n) => n.type === 'image' && currentOutput(n))
  const library = recentFirst(subjects.filter((s) => s.kind === kind))

  return (
    <Modal title={fresh ? t('shots.addKind', kindName) : asset.name || kindName} wide onClose={() => { if (fresh && (name.trim() || description.trim())) target({}); onClose() }}>
      <nav className="cr-sc-tabs">
        {TABS.map((k) => <button key={k} className={k === tab ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`shots.tab.${k}`)}</button>)}
      </nav>
      <div className="cr-sc-tabbody">
        {tab === 'ai' && (
          <div className="cr-sc-design">
            {fresh && <input value={name} placeholder={t('shots.namePlaceholder', kindName)} onChange={(e) => setName(e.target.value)} />}
            <textarea autoFocus value={description} placeholder={t(fresh ? 'shots.designPlaceholder' : 'p2.designPlaceholder')} onChange={(e) => setDescription(e.target.value)} />
            <footer>
              <AssetSettings value={setup} onChange={setSetup} />
              {!fresh && description.trim() !== asset.description.trim() && <label className="cr-p2-sync"><Check on={sync} onClick={() => setSync(!sync)} />{t('p2.syncDescription')}</label>}
              <span className="cr-gen-fill" />
              <button className="cr-sc-cta" disabled={!description.trim()} onClick={generate}>{t('shots.confirmGenerate')}</button>
            </footer>
          </div>
        )}
        {tab === 'canvas' && (images.length ? (
          <div className="cr-sc-grid">
            {images.map((n) => {
              const on = n.data.scriptRef === current
              return (
                <button key={n.id} className={on ? 'is-current' : ''} disabled={on} onClick={() => bindNode(n)}>
                  <img src={currentOutput(n)!} />{on && <em className="cr-p2-current">{t('p2.current')}</em>}<span>{n.data.name}</span>
                </button>
              )
            })}
          </div>
        ) : <p className="cr-sc-none">{t('shots.noCanvasImages')}</p>)}
        {tab === 'upload' && <button className="cr-sc-drop" onClick={() => void upload()}><IconUpload size={28} />{t('shots.uploadPick')}</button>}
        {tab === 'library' && (library.length ? (
          <div className="cr-sc-grid">
            {library.map((s) => <button key={s.id} onClick={() => pickSubject(s)}><img src={s.image} /><span>{s.name}</span></button>)}
          </div>
        ) : <p className="cr-sc-none">{t('shots.noLibrary', kindName)}</p>)}
      </div>
    </Modal>
  )
}
