import { useState } from 'react'

import { assetBatch, upstreamAsset, type AssetJob } from '../assetGen'
import { assetGroups } from '../entityRefs'
import { assetSetup } from '../assetSetup'
import { t } from '../../platform/i18n'
import { run, usePhase } from '../../generation/jobs'
import type { Asset, AssetKind, Script } from '../script'
import { currentOutput, kindNode, useReel, type NodeOf, type ReelNode } from '../../canvas/store'
import { IconCheck } from '../../ui/icons'
import { Check, Modal } from './Modal'
import { AssetSettings } from './AssetSettings'
import { assetImageNode } from '../stages'
import '../../styles/script.css'

type Status = 'idle' | 'queued' | 'running' | 'done' | 'failed'

interface Row { kind: AssetKind; asset: Asset; prompt: string; checked: boolean }

function useStatus(scriptId: string, assetId: string): { status: Status; error: string } {
  const n = useReel((s) => assetImageNode(s.nodes, scriptId, assetId))
  const phase = usePhase((s) => (n?.data.job ? s[n.data.job.id] : undefined))
  if (!n) return { status: 'idle', error: '' }
  if (n.data.job) return { status: phase && 'ahead' in phase && phase.ahead > 0 ? 'queued' : 'running', error: '' }
  if (n.data.error) return { status: 'failed', error: n.data.error }
  return { status: currentOutput(n) ? 'done' : 'idle', error: '' }
}

const done = (nodes: ReelNode[], scriptId: string, a: Asset) => {
  const n = assetImageNode(nodes, scriptId, a.id)
  return !!n && !!currentOutput(n)
}

function BadgeOf({ status }: { status: Status }) {
  if (status === 'queued') return <span className="cr-p2-queued">{t('p2.queued')}</span>
  if (status === 'running') return <i className="cr-spinner cr-p2-spin" />
  if (status === 'done') return <IconCheck size={12} />
  if (status === 'failed') return <span className="cr-p2-failed">✕</span>
  return null
}

function AssetRow({ scriptId, row, onToggle, onPrompt, onRetry }: { scriptId: string; row: Row; onToggle: () => void; onPrompt: (v: string) => void; onRetry: () => void }) {
  const { status, error } = useStatus(scriptId, row.asset.id)
  return (
    <div className={`cr-p2-row${status === 'failed' ? ' is-failed' : ''}`}>
      <Check on={row.checked && status !== 'done'} onClick={() => { if (status !== 'done') onToggle() }} />
      <div className="cr-p2-main">
        <div className="cr-p2-head"><b>{row.asset.name || t('shots.unnamed')}</b><em>{t(`shots.kind.${row.kind}`)}</em></div>
        <textarea value={row.prompt} onChange={(e) => onPrompt(e.target.value)} />
        {status === 'failed' && error && <p className="cr-p2-error">{error}</p>}
      </div>
      <div className="cr-p2-state">
        <BadgeOf status={status} />
        {status === 'failed' && <button className="cr-p2-retry" onClick={onRetry}>{t('p2.retry')}</button>}
      </div>
    </div>
  )
}

export function BatchDialog({ node, script, onClose }: { node: NodeOf<'script'>; script: Script; onClose: () => void }) {
  const nodes = useReel((s) => s.nodes)
  const [setup, setSetup] = useState(assetSetup)
  const [rows, setRows] = useState<Row[]>(() => assetGroups(script).flatMap(([kind, list]) => list
    .filter((a) => a.description.trim() && !done(nodes, node.id, a))
    .map((asset) => ({ kind, asset, prompt: asset.description.trim(), checked: true }))))
  const open = rows.filter((r) => !done(nodes, node.id, r.asset))
  const picked = open.filter((r) => r.checked)
  const failed = open.filter((r) => assetImageNode(nodes, node.id, r.asset.id)?.data.error)
  const finished = assetGroups(script).flatMap(([, list]) => list).filter((a) => done(nodes, node.id, a)).length
  const edit = (id: string, part: Partial<Row>) => setRows(rows.map((r) => (r.asset.id === id ? { ...r, ...part } : r)))
  const job = (r: Row): AssetJob => ({ kind: r.kind, asset: r.asset, prompt: r.prompt.trim() })

  const start = () => {
    assetBatch(kindNode(node.id, 'script')!, picked.map(job), setup)
    onClose()
  }
  const retry = (r: Row) => void run(upstreamAsset(kindNode(node.id, 'script')!, job(r), setup))
  const all = picked.length === open.length && open.length > 0

  return (
    <Modal title={t('p2.batchTitle')} wide onClose={onClose}>
      <div className="cr-sc-list cr-p2-list">
        {rows.length ? assetGroups(script).map(([kind]) => {
          const list = rows.filter((r) => r.kind === kind)
          return list.length ? (
            <section key={kind}>
              <h5>{t(`shots.kind.${kind}`)} ({list.length})</h5>
              {list.map((r) => (
                <AssetRow
                  key={r.asset.id}
                  scriptId={node.id}
                  row={r}
                  onToggle={() => edit(r.asset.id, { checked: !r.checked })}
                  onPrompt={(prompt) => edit(r.asset.id, { prompt })}
                  onRetry={() => retry(r)}
                />
              ))}
            </section>
          ) : null
        }) : <p className="cr-sc-none">{finished ? t('p2.allDone', finished) : t('p2.empty')}</p>}
      </div>
      <footer className="cr-sc-modal-foot">
        <Check on={all} onClick={() => setRows(rows.map((r) => ({ ...r, checked: !all })))} />
        <span className="cr-sc-muted">{picked.length ? t('shots.selected', picked.length, open.length) : t('p2.selectFirst')}</span>
        <AssetSettings value={setup} onChange={setSetup} />
        <span className="cr-gen-fill" />
        {failed.length > 0 && <button className="cr-p2-retryall" onClick={start}>{t('p2.retryFailed', failed.length)}</button>}
        <button className="cr-sc-cta" disabled={!picked.length || picked.some((r) => !r.prompt.trim())} onClick={start}>{t('p2.generateN', picked.length)}</button>
      </footer>
    </Modal>
  )
}
