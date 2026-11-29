import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { uploadFile } from '../../platform/gateway/api'
import { t } from '../../platform/i18n'
import { IconClose } from '../../ui/icons'
import { HistoryGrid } from './HistoryGrid'
import type { ImportMode } from './parse'
import { importScene, useSceneImport } from './run'
import '../../styles/d3import.css'

type Tab = 'local' | 'history' | 'json'

function Radio({ on }: { on: boolean }) {
  return <span className={`cr-d3i-radio${on ? ' is-on' : ''}`}>{on && <i />}</span>
}

export function SceneImportDialog({ nodeId, onClose }: { nodeId: string; onClose: () => void }) {
  const state = useSceneImport((s) => s[nodeId])
  const busy = !!state?.busy
  const [tab, setTab] = useState<Tab>('local')
  const [local, setLocal] = useState('')
  const [history, setHistory] = useState('')
  const [json, setJson] = useState('')
  const [mode, setMode] = useState<ImportMode>('insert')
  const [charactersOnly, setCharactersOnly] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [over, setOver] = useState(false)
  const imageInput = useRef<HTMLInputElement>(null)
  const jsonInput = useRef<HTMLInputElement>(null)
  const image = tab === 'local' ? local : tab === 'history' ? history : ''
  const people = tab !== 'json' && charactersOnly
  const ready = !busy && !uploading && (tab === 'json' ? !!json.trim() : !!image)

  const upload = async (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return
    setUploading(true)
    setError('')
    try { setLocal(await uploadFile(file, file.name)) } catch (e) { setError(e instanceof Error ? e.message : String(e)) } finally { setUploading(false) }
  }
  const readJson = async (file: File | undefined) => {
    if (!file) return
    try { setJson(await file.text()) } catch { setError(t('d3i.jsonReadFailed')) }
  }
  const submit = () => {
    if (!ready) return
    setError('')
    void importScene(nodeId, tab === 'json' ? { kind: 'json', text: json } : { kind: 'image', url: image, charactersOnly }, mode).then((ok) => { if (ok) onClose() })
  }
  const tabButton = (id: Tab) => (
    <button className={tab === id ? 'is-active' : ''} disabled={busy} onClick={() => { setTab(id); setError('') }}>{t(`d3i.tab.${id}`)}</button>
  )
  const modes: ImportMode[] = ['insert', 'replace']
  const shownError = error || state?.error || state?.warning

  return createPortal(
    <div className="cr-dialog-mask cr-d3i-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="cr-d3i" role="dialog" aria-label={t('d3i.title')}>
        <header>
          <b>{t('d3i.title')}</b>
          <button className="cr-d3i-close" title={t('d3i.close')} onClick={onClose}><IconClose size={14} /></button>
        </header>
        <div className="cr-d3i-body">
          <nav className="cr-d3i-tabs">{tabButton('local')}{tabButton('history')}{tabButton('json')}</nav>
          <input ref={imageInput} type="file" accept="image/*" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
          <input ref={jsonInput} type="file" accept=".json,application/json,text/json,text/plain" hidden onChange={(e) => { void readJson(e.target.files?.[0]); e.target.value = '' }} />
          {tab === 'local' && (
            <button
              className={`cr-d3i-drop${local ? ' has-image' : ''}${over ? ' is-over' : ''}`}
              disabled={busy || uploading}
              onClick={() => imageInput.current?.click()}
              onDragOver={(e) => { e.preventDefault(); setOver(true) }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => { e.preventDefault(); setOver(false); void upload(e.dataTransfer.files?.[0]) }}
            >
              {uploading ? <span className="cr-spinner cr-spinner-sm" /> : local ? (
                <>
                  <img src={local} alt="" draggable={false} />
                  {!busy && <span className="cr-d3i-reupload">{t('d3i.reupload')}</span>}
                </>
              ) : (
                <>
                  <span className="cr-d3i-drop-title"><u>{t('d3i.clickUpload')}</u> {t('d3i.or')} {t('d3i.dragUpload')}</span>
                  <span className="cr-d3i-drop-hint">{t('d3i.uploadHint')}</span>
                </>
              )}
            </button>
          )}
          {tab === 'history' && <div className="cr-d3i-box"><HistoryGrid picked={history} onPick={setHistory} /></div>}
          {tab === 'json' && (
            <div className="cr-d3i-box cr-d3i-json">
              <div className="cr-d3i-json-head">
                <span>{t('d3i.jsonHint')}</span>
                <button className="cr-d3i-small" disabled={busy} onClick={() => jsonInput.current?.click()}>{t('d3i.chooseFile')}</button>
              </div>
              <textarea value={json} disabled={busy} spellCheck={false} placeholder={t('d3i.jsonPlaceholder')} onChange={(e) => setJson(e.target.value)} />
            </div>
          )}
          <div className="cr-d3i-modes">
            <span>{t('d3i.modeLabel')}</span>
            <div>
              {modes.map((m) => (
                <button key={m} className={mode === m ? 'is-on' : ''} onClick={() => setMode(m)}>
                  <Radio on={mode === m} />
                  <span><b>{t(`d3i.${m}.title`)}</b><small title={t(`d3i.${m}.desc`)}>{t(`d3i.${m}.desc`)}</small></span>
                </button>
              ))}
            </div>
            {tab !== 'json' && (
              <button className={`cr-d3i-people${charactersOnly ? ' is-on' : ''}`} disabled={busy} onClick={() => setCharactersOnly(!charactersOnly)}>
                <Radio on={charactersOnly} />
                <b>{t('d3i.charactersOnly')}</b>
                <small>{t('d3i.charactersOnlyDesc')}</small>
              </button>
            )}
          </div>
          {shownError && <div className="cr-d3i-error">{shownError}</div>}
        </div>
        <footer>
          <span>{t(tab === 'json' ? 'd3i.jsonCloseHint' : people ? 'd3i.peopleCloseHint' : 'd3i.sceneCloseHint')}</span>
          <button className="cr-d3i-go" disabled={!ready} onClick={submit}>
            {busy ? <><span className="cr-spinner cr-spinner-sm" />{t('d3i.analyzing')}</> : t(tab === 'json' ? 'd3i.importJson' : people ? 'd3i.makeMeshes' : 'd3i.makeLayout')}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
