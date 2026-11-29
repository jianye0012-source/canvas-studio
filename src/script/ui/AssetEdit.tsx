import { Fragment, useState } from 'react'

import { t } from '../../platform/i18n'
import { shotKey, type Asset, type AssetKind, type Script } from '../script'
import { toast } from '../../ui/Toast'
import { deleteAsset, LISTS, mergeAsset, referencing, splitAsset, type Hit } from '../assetOps'
import { Check, Modal } from './Modal'
import '../../styles/script.css'

export const roleOf = (kind: AssetKind) => t(`assetedit.role.${kind}`)

interface Props { nodeId: string; script: Script; kind: AssetKind; asset: Asset; onClose: () => void }

export function DeleteDialog({ nodeId, script, kind, asset, onClose }: Props) {
  const [clear, setClear] = useState(false)
  const count = referencing(script, kind, asset).length
  const role = roleOf(kind)
  const go = () => {
    deleteAsset(nodeId, kind, asset, clear)
    toast(t('assetedit.deleted', role, asset.name) + (clear && count ? t(`assetedit.cleared.${kind}`) : ''))
    onClose()
  }
  return (
    <Modal title={t('assetedit.deleteTitle')} onClose={onClose}>
      <div className="cr-ae-body">
        <p>{count ? t('assetedit.refSummary', asset.name, role, count) : t('assetedit.renameSummary', asset.name, role)}</p>
        <button className={`cr-ae-option${clear ? '' : ' is-on'}`} onClick={() => setClear(false)}>
          <b>{t('assetedit.keepText')}</b><span>{t('assetedit.keepTextHint')}</span>
        </button>
        <button className={`cr-ae-option${clear ? ' is-on' : ''}`} onClick={() => setClear(true)}>
          <b>{t(`assetedit.clear.${kind}`)}</b><span>{t('assetedit.clearHint')}</span>
        </button>
      </div>
      <footer className="cr-ae-foot">
        <button onClick={onClose}>{t('assetedit.cancel')}</button>
        <button className="is-danger" onClick={go}>{t('assetedit.delete')}</button>
      </footer>
    </Modal>
  )
}

export function MergeDialog({ nodeId, script, kind, asset, onClose }: Props) {
  const [replace, setReplace] = useState(false)
  const others = (script[LISTS[kind]] ?? []).filter((a) => a.id !== asset.id)
  const [target, setTarget] = useState(others[0]?.id ?? '')
  const into = others.find((a) => a.id === target)
  const go = () => {
    mergeAsset(nodeId, kind, asset, into!, replace)
    toast(t(replace ? 'assetedit.replaced' : 'assetedit.merged', asset.name, into!.name))
    onClose()
  }
  return (
    <Modal title={`${t(replace ? 'assetedit.replace' : 'assetedit.merge')} · ${asset.name || t('shots.unnamed')}`} onClose={onClose}>
      <nav className="cr-sc-tabs">
        <button className={replace ? '' : 'is-active'} onClick={() => setReplace(false)}>{t('assetedit.merge')}</button>
        <button className={replace ? 'is-active' : ''} onClick={() => setReplace(true)}>{t('assetedit.replace')}</button>
      </nav>
      <div className="cr-ae-body">
        <h5>{t('assetedit.target')}</h5>
        {others.length ? (
          <div className="cr-ae-targets">
            {others.map((a) => (
              <button key={a.id} className={`cr-ae-option${a.id === target ? ' is-on' : ''}`} onClick={() => setTarget(a.id)}>
                <b>{a.name || t('shots.unnamed')}</b><span>{a.description}</span>
              </button>
            ))}
          </div>
        ) : <p>{t('assetedit.noTarget', roleOf(kind))}</p>}
        {into && <p className="cr-ae-note">{replace ? t('assetedit.replaceConfirm', asset.name, into.name) : t('assetedit.mergeConfirm', asset.name, into.name)}</p>}
      </div>
      <footer className="cr-ae-foot">
        <button onClick={onClose}>{t('assetedit.cancel')}</button>
        <button className="is-primary" disabled={!into} onClick={go}>{t(replace ? 'assetedit.confirmReplace' : 'assetedit.confirmMerge')}</button>
      </footer>
    </Modal>
  )
}

export function SplitDialog({ nodeId, script, kind, asset, onClose }: Props) {
  const shots = referencing(script, kind, asset)
  const [picked, setPicked] = useState<string[]>([])
  const [name, setName] = useState(t('assetedit.splitName', asset.name))
  const toggle = (k: string) => setPicked(picked.includes(k) ? picked.filter((x) => x !== k) : [...picked, k])
  const go = () => {
    if (!splitAsset(nodeId, kind, asset, picked, name)) return toast(t('assetedit.splitNone'), true)
    toast(t('assetedit.splitDone', name.trim(), picked.length))
    onClose()
  }
  return (
    <Modal title={`${t('assetedit.split')} · ${asset.name || t('shots.unnamed')}`} onClose={onClose}>
      <div className="cr-ae-body">
        <p>{t('assetedit.splitHint', roleOf(kind))}</p>
        <input className="cr-ae-input" value={name} placeholder={t('assetedit.splitPlaceholder')} onChange={(e) => setName(e.target.value)} />
        <div className="cr-sc-list cr-ae-shots">
          {shots.length ? shots.map((s) => (
            <label key={shotKey(s)} className="cr-sc-item">
              <Check on={picked.includes(shotKey(s))} onClick={() => toggle(shotKey(s))} />
              <b>{t('shots.shotN', s.number)}</b>
              <span>{s.plot.trim() || t('assetedit.empty')}</span>
            </label>
          )) : <p className="cr-sc-none">{t('assetedit.splitNone')}</p>}
        </div>
      </div>
      <footer className="cr-ae-foot">
        <span className="cr-sc-muted">{t('shots.selected', picked.length, shots.length)}</span>
        <span className="cr-gen-fill" />
        <button onClick={onClose}>{t('assetedit.cancel')}</button>
        <button className="is-primary" disabled={!picked.length || !name.trim()} onClick={go}>{t('assetedit.confirmSplit')}</button>
      </footer>
    </Modal>
  )
}

function Marked({ text, from, to }: { text: string; from: string; to: string }) {
  return <>{text.split(from).map((part, i) => <Fragment key={i}>{i > 0 && <><del>{from}</del><ins>{to}</ins></>}{part}</Fragment>)}</>
}

export function RenameDialog({ hits, from, to, onAnswer }: { hits: Hit[]; from: string; to: string; onAnswer: (ok: boolean) => void }) {
  return (
    <Modal title={t('assetedit.syncTitle')} onClose={() => onAnswer(false)}>
      <div className="cr-ae-body cr-ae-hits">
        <p>{t('assetedit.syncHint')}</p>
        {hits.slice(0, 8).map((h) => (
          <div key={`${h.shot}-${h.field}`} className="cr-ae-hit">
            <small>{t('shots.shotN', h.shot)} · {t(`assetedit.field.${h.field}`)}</small>
            <span><Marked text={h.before} from={from} to={to} /></span>
          </div>
        ))}
        {hits.length > 8 && <p>{t('assetedit.syncMore', hits.length - 8)}</p>}
      </div>
      <footer className="cr-ae-foot">
        <button onClick={() => onAnswer(false)}>{t('assetedit.cancel')}</button>
        <button className="is-primary" onClick={() => onAnswer(true)}>{t('assetedit.syncSave')}</button>
      </footer>
    </Modal>
  )
}
