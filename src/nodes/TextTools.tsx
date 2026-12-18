import { useRef, useState } from 'react'

import type { NodeOf } from '../canvas/store'
import { t } from '../platform/i18n'
import { saveBlob } from '../platform/download'
import { IconDownload, IconSpark } from '../ui/icons'
import { Popover } from '../ui/Popover'
import { toast } from '../ui/Toast'
import { importInto, pickDocuments, REWRITES, rewriteText, TEXT_LIMIT } from './textDocs'
import '../styles/canvas.css'

const IconImport = () => (
  <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M11.5 2.5H5.5a1 1 0 00-1 1v13a1 1 0 001 1h9a1 1 0 001-1v-10zM11.5 2.5v4h4M10 9v5.5M7.5 12l2.5 2.5 2.5-2.5" />
  </svg>
)

export async function importDocument(id: string) {
  const [file] = await pickDocuments(false)
  if (!file) return
  try {
    const cut = await importInto(id, file)
    toast(cut ? t('textDoc.cut', TEXT_LIMIT) : t('textDoc.done', file.name))
  } catch (e) {
    toast(t('textDoc.failed', e instanceof Error ? e.message : String(e)), true)
  }
}

export function ImportButton({ node, className = 'cr-nt-btn' }: { node: NodeOf<'text'>; className?: string }) {
  return <button className={`${className} nodrag`} title={t('textDoc.importTip')} onClick={() => void importDocument(node.id)}><IconImport />{t('textDoc.import')}</button>
}

export function TextTools({ node }: { node: NodeOf<'text'> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [own, setOwn] = useState('')
  const go = async (how: string) => {
    setOpen(false)
    setBusy(true)
    try {
      await rewriteText(node.id, how)
    } catch (e) {
      toast(e instanceof Error ? e.message : String(e), true)
    } finally {
      setBusy(false)
    }
  }
  const empty = !node.data.text.trim()
  const save = () => saveBlob(new Blob([node.data.text], { type: 'text/plain;charset=utf-8' }), `${node.data.name}.txt`)
  return (
    <div className="cr-text-tools">
      <ImportButton node={node} />
      <button className="cr-nt-btn" disabled={empty} title={t('tools.download')} onClick={save}><IconDownload size={14} /></button>
      <button ref={ref} className={`cr-nt-btn${open ? ' is-open' : ''}`} disabled={busy || empty} title={empty ? t('textDoc.rewriteEmpty') : t('textDoc.rewriteTip')} onClick={() => setOpen(!open)}>
        {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconSpark size={14} />}{t('textDoc.rewrite')}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-group-menu cr-rewrite-menu">
        {REWRITES.map((how) => <button key={how} className="cr-menu-item" onClick={() => void go(how)}>{t(`textDoc.rw.${how}`)}</button>)}
        <div className="cr-menu-sep" />
        <form className="cr-rewrite-own" onSubmit={(e) => { e.preventDefault(); if (own.trim()) void go(own.trim()) }}>
          <input value={own} placeholder={t('textDoc.rewriteOwn')} onChange={(e) => setOwn(e.target.value)} />
        </form>
      </Popover>
    </div>
  )
}
