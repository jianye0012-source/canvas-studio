import { useReactFlow } from '@xyflow/react'
import { useEffect, useState } from 'react'

import { BASE } from '../../canvas/layout'
import { freeSpot } from '../../canvas/placement'
import { useReel } from '../../canvas/store'
import { useUi } from '../../canvas/ui/uiState'
import { download } from '../../platform/download'
import { t } from '../../platform/i18n'
import { ask } from '../../ui/ask'
import { chooseFiles, uploadAll } from '../../ui/files'
import { IconCheck, IconClose, IconDownload, IconPlus, IconTrash, IconUpload } from '../../ui/icons'
import { toast, toastError } from '../../ui/Toast'
import { IconGrid, IconGrid9 } from '../../generation/ui/icons'
import { mediaDraft } from '../assets'
import { loadUploads, recordUploads, removeUploads, useUploadList, type UploadEntry } from '../uploads'
import { ApplyButton } from './ApplyButton'
import { openSaveAsset } from './AssetDialogs'
import { attachMedia, sendPicked } from './assetActions'
import { stamp } from './AssetPreview'
import { Cell } from './HistoryDialog'
import { HistoryViewer } from './HistoryViewer'

const KINDS = ['', 'image', 'video', 'audio'] as const
const SIZES = [248, 182, 148, 128, 108]

const keyOf = (e: UploadEntry) => `${e.project}\u0000${e.src}`
const media = (list: UploadEntry[]) => list.map((e) => ({ name: e.name, kind: e.kind, src: e.src }))

export function UploadsPane({ close }: { close: () => void }) {
  const project = useReel((s) => s.id)
  const entries = useUploadList((s) => s.entries)
  const reference = useUi((s) => !!s.pickTo && s.pickTo !== 'agent')
  const rf = useReactFlow()
  const [here, setHere] = useState(true)
  const [kind, setKind] = useState<(typeof KINDS)[number]>('')
  const [oldest, setOldest] = useState(false)
  const [size, setSize] = useState(2)
  const [picked, setPicked] = useState<string[]>([])
  const [viewing, setViewing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { void loadUploads() }, [])
  useEffect(() => { setPicked([]) }, [here, kind, oldest])

  const pool = entries.filter((e) => !here || e.project === project)
  const items = pool.filter((e) => !kind || e.kind === kind)
  if (oldest) items.reverse()
  const chosen = items.filter((e) => picked.includes(keyOf(e)))
  const batch = reference || picked.length > 0
  const toggle = (e: UploadEntry) => setPicked(picked.includes(keyOf(e)) ? picked.filter((k) => k !== keyOf(e)) : [...picked, keyOf(e)])
  const open = (e: UploadEntry) => (batch ? toggle(e) : setViewing(e.src))

  const apply = (list: UploadEntry[]) => {
    if (!sendPicked(media(list))) {
      const at = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
      const { addNode } = useReel.getState()
      list.forEach((e, i) => addNode(e.kind, freeSpot({ x: at.x - BASE / 2 + i * (BASE + 40), y: at.y - BASE / 2 }, BASE, BASE), { outputs: [e.src], name: e.name }))
      toast(t('massets.sentToCanvas'))
    }
    close()
  }
  const remove = async (list: UploadEntry[]) => {
    if (!(await ask({ title: t('massets.batchDelete'), message: t('massets.batchDeleteAsk', list.length), confirm: t('massets.delete'), danger: true }))) return
    await removeUploads(list)
    setPicked((old) => old.filter((k) => !list.some((e) => keyOf(e) === k)))
    toast(t('massets.deletedCount', list.length))
  }
  const save = (list: UploadEntry[]) => openSaveAsset(list.map((e) => mediaDraft(e.src, e.kind, e.src, e.name)))
  const upload = async () => {
    setBusy(true)
    try {
      const files = await chooseFiles('image/*,video/*,audio/*', true)
      const done = recordUploads(await uploadAll(files))
      const kinds = [...new Set(done.map((p) => p.kind))]
      if (kinds.length === 1) setKind(kinds[0])
    } catch (e) {
      toastError(e)
    }
    setBusy(false)
  }
  const uploadButton = (className: string) => (
    <button className={className} disabled={busy} onClick={() => void upload()}><IconUpload size={14} />{t('massets.upload')}</button>
  )

  return (
    <div className="cr-libdlg-pane">
      <header className="cr-hist-head cr-libdlg-tabs">
        {[true, false].map((x) => (
          <button key={String(x)} className={x === here ? 'is-active' : ''} onClick={() => setHere(x)}>{t(x ? 'massets.thisProject' : 'massets.allProjects')}</button>
        ))}
        <span className="cr-gen-fill" />
        <button className="cr-chars-icon" title={t('massets.close')} onClick={close}><IconClose size={16} /></button>
      </header>
      <div className="cr-hist-bar">
        {KINDS.map((k) => (
          <button key={k || 'all'} className={`cr-hist-tab${k === kind ? ' is-active' : ''}`} onClick={() => setKind(k)}>
            {t(k ? `hist.kind.${k}` : 'massets.all')}<small>{pool.filter((e) => !k || e.kind === k).length}</small>
          </button>
        ))}
        <span className="cr-gen-fill" />
        <label className="cr-hist-size" title={t('hist.size')}>
          <IconGrid size={14} />
          <input type="range" min={0} max={SIZES.length - 1} step={1} value={size} onChange={(e) => setSize(Number(e.target.value))} />
          <IconGrid9 size={14} />
        </label>
        <button className="cr-hist-btn" onClick={() => setOldest(!oldest)}>⇅ {t(oldest ? 'hist.oldest' : 'hist.newest')}</button>
        {here && uploadButton('cr-hist-btn')}
      </div>
      <div className="cr-hist-body" style={{ ['--cell' as string]: `${SIZES[size]}px` }}>
        {items.length === 0 ? (
          <div className="cr-side-empty cr-uploads-empty">
            <p>{t('massets.noUploads')}</p>
            {here && uploadButton('cr-hist-act')}
          </div>
        ) : (
          <div className="cr-hist-grid">
            {items.map((e) => {
              const on = picked.includes(keyOf(e))
              return (
                <div key={keyOf(e)} data-src={e.src} role="button" tabIndex={0} className={`cr-hist-cell${on ? ' is-picked' : ''}`} title={e.name}
                  onClick={() => open(e)} onKeyDown={(ev) => { if (ev.key === 'Enter') open(e) }}>
                  <Cell e={e} />
                  <button className={`cr-hist-check${on ? ' is-on' : batch ? '' : ' cr-hist-quick'}`} role="checkbox" aria-checked={on} onClick={(ev) => { ev.stopPropagation(); toggle(e) }}>
                    {on && <IconCheck size={12} />}
                  </button>
                  {!batch && (
                    <span className="cr-hist-acts" onClick={(ev) => ev.stopPropagation()}>
                      <button title={t('chars.addToCanvas')} onClick={() => apply([e])}><IconPlus size={14} /></button>
                      <button title={t('tools.download')} onClick={() => download(e.src)}><IconDownload size={14} /></button>
                      <button className="is-danger" title={t('home.delete')} onClick={() => void remove([e])}><IconTrash size={14} /></button>
                    </span>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
      {viewing && (
        <HistoryViewer list={items} first={viewing}
          facts={(e) => `${t(`hist.kind.${e.kind}`)} · ${t('massets.createdAt')} ${stamp(e.created)}`}
          addLabel={t('chars.addToCanvas')} onSave={(e) => { setViewing(null); save([e]) }} onAdd={(e) => apply([e])}
          onDelete={(e) => void remove([e])} onClose={() => setViewing(null)} />
      )}
      {chosen.length > 0 && (
        <footer className="cr-hist-foot">
          <span className="cr-hist-count">{t('home.picked', chosen.length)}</span>
          <span className="cr-gen-fill" />
          <button className="cr-hist-act" onClick={() => setPicked([])}>{t('ask.cancel')}</button>
          {!reference && (
            <>
              <button className="cr-hist-act is-danger" title={t('massets.delete')} onClick={() => void remove(chosen)}><IconTrash size={14} /></button>
              <button className="cr-hist-act" title={t('massets.download')} onClick={() => chosen.forEach((e) => download(e.src))}><IconDownload size={14} /></button>
              <button className="cr-hist-act" onClick={() => save(chosen)}>{t('hist.save')}</button>
            </>
          )}
          <ApplyButton className="cr-hist-act is-primary" onCanvas={() => apply(chosen)} onAgent={() => { attachMedia(media(chosen)); close() }} />
        </footer>
      )}
    </div>
  )
}
