import { useState } from 'react'
import { createPortal } from 'react-dom'

import { applyDraft, optimizable, optimizeAll, restoreDraft, type Draft } from '../batchOptimize'
import { focusOn } from '../../canvas/focus'
import { t } from '../../platform/i18n'
import { OPTIMIZE_SYSTEM } from '../../platform/llm'
import type { ReelNode } from '../../canvas/store'
import { ROLES, systemFor } from './DirectorStyle'
import { IconCheck, IconClose, IconCopy, IconSpark } from '../../ui/icons'
import { ErrorNotice } from '../../ui/AgentSettingsLink'
import '../../styles/generation.css'

function Item({ d, applied, error, onApply, onRestore }: { d: Draft; applied: boolean; error?: string; onApply: () => void; onRestore: () => void }) {
  const [compare, setCompare] = useState(false)
  return (
    <div className="cr-bo-item">
      <header>
        <button className="cr-bo-name" title={t('bo.locate')} onClick={() => focusOn([d.id])}>{d.name}</button>
        <span className="cr-gen-fill" />
        <button className={`cr-bo-tab${compare ? ' is-on' : ''}`} onClick={() => setCompare(!compare)}>{t('bo.compare')}</button>
        <button className="cr-bo-icon" title={t('bo.copy')} onClick={() => void navigator.clipboard.writeText(d.after)}><IconCopy size={14} /></button>
      </header>
      {compare && <><small>{t('ds.before')}</small><p className="cr-bo-before">{d.before}</p><small>{t('ds.after')}</small></>}
      <p>{d.after}</p>
      {error && <div className="cr-bo-error">{error}</div>}
      <footer>
        {applied
          ? <><span className="cr-bo-done"><IconCheck />{t('bo.applied')}</span><button className="cr-bo-link" onClick={onRestore}>{t('bo.restore')}</button></>
          : <button className="cr-bo-apply" onClick={onApply}>{t('bo.applyOne')}</button>}
      </footer>
    </div>
  )
}

function Dialog({ nodes, onClose }: { nodes: ReelNode[]; onClose: () => void }) {
  const [role, setRole] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [drafts, setDrafts] = useState<Draft[] | null>(null)
  const [applied, setApplied] = useState<string[]>([])
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [failed, setFailed] = useState<string | Error>('')
  const generate = async () => {
    setBusy(true)
    setFailed('')
    try {
      setDrafts(await optimizeAll(nodes, role ? systemFor(role) : OPTIMIZE_SYSTEM))
      setApplied([])
      setErrors({})
    } catch (e) {
      setFailed(e instanceof Error ? e : String(e))
    }
    setBusy(false)
  }
  const act = (d: Draft, fn: (d: Draft) => string | null, done: boolean) => {
    const error = fn(d)
    setErrors((all) => ({ ...all, [d.id]: error ?? '' }))
    if (!error) setApplied((ids) => (done ? [...ids, d.id] : ids.filter((id) => id !== d.id)))
  }
  const pending = drafts?.filter((d) => !applied.includes(d.id)) ?? []
  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-dialog cr-bo" onClick={(e) => e.stopPropagation()}>
        <header>
          <IconSpark size={18} /><b>{drafts ? t('bo.result') : t('bo.title')}</b>
          {drafts && <small>{t('bo.count', drafts.length)}</small>}
          <span className="cr-gen-fill" />
          <button className="cr-bo-icon" onClick={onClose}><IconClose size={16} /></button>
        </header>
        {drafts ? (
          <div className="cr-bo-list">
            {drafts.map((d) => <Item key={d.id} d={d} applied={applied.includes(d.id)} error={errors[d.id]} onApply={() => act(d, applyDraft, true)} onRestore={() => act(d, restoreDraft, false)} />)}
          </div>
        ) : (
          <div className="cr-bo-pick">
            <small>{t('bo.nodes', nodes.length)}</small>
            <small>{t('ds.pick')}</small>
            <div className="cr-bo-roles">
              {ROLES.map((r) => (
                <button key={r.key} className={role === r.key ? 'is-active' : ''} disabled={busy} onClick={() => setRole(role === r.key ? null : r.key)}>
                  <i style={{ background: r.color }} /><b>{t(`ds.${r.key}.name`)}</b><small>{t(`ds.${r.key}.desc`)}</small>
                </button>
              ))}
            </div>
          </div>
        )}
        {failed && <div className="cr-bo-error"><ErrorNotice error={failed} prefix={`${t('bo.failed')}: `} /></div>}
        <footer>
          {drafts && <button className="cr-bo-ghost" disabled={busy} onClick={() => void generate()}>{t('ds.again')}</button>}
          <span className="cr-gen-fill" />
          {drafts
            ? <button className="cr-bo-go" disabled={!pending.length} onClick={() => pending.forEach((d) => act(d, applyDraft, true))}>{t('bo.applyAll')}</button>
            : <button className="cr-bo-go" disabled={busy} onClick={() => void generate()}>{busy ? <><span className="cr-spinner cr-spinner-sm" />{t('ds.thinking')}</> : t('ds.generate')}</button>}
        </footer>
      </div>
    </div>,
    document.body,
  )
}

export function BatchOptimizeButton({ nodes }: { nodes: ReelNode[] }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button className="cr-nt-btn" onClick={() => setOpen(true)}><IconSpark size={16} />{t('bo.button')}</button>
      {open && <Dialog nodes={nodes.filter(optimizable)} onClose={() => setOpen(false)} />}
    </>
  )
}
