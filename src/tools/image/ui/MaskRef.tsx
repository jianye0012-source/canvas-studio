import { useEffect, useRef, useState } from 'react'

import { t } from '../../../platform/i18n'
import { loadHistory, useHistory } from '../../../library/library'

import { pickFiles } from '../../../ui/files'
import { IconHistory, IconTrash, IconUpload } from '../../../ui/icons'
import { useMask, type Draft, type Ref } from './maskEdit'
import { IconRefImage } from './maskIcons'

const MAX_REFS = 8
const SHOWN = 12

export function RefThumb({ draft, url }: { draft: Draft; url: string }) {
  const set = useMask((s) => s.set)
  return (
    <div className="cr-me-ref">
      <img src={url} alt="" />
      <button title={t('me.delete')} onClick={() => set({ draft: { ...draft, ref: undefined } })}><IconTrash size={12} /></button>
    </div>
  )
}

export function RefButton({ draft }: { draft: Draft }) {
  const { regions, set } = useMask()
  const [open, setOpen] = useState(false)
  const [gallery, setGallery] = useState(false)
  const [busy, setBusy] = useState(false)
  const entries = useHistory((s) => s.entries)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const full = new Set(regions.flatMap((r) => (r.ref ? [r.ref.url] : []))).size >= MAX_REFS
  const pick = (ref: Ref) => {
    setOpen(false)
    set({ draft: { ...useMask.getState().draft!, ref } })
  }
  const upload = async () => {
    setOpen(false)
    setBusy(true)
    const [file] = await pickFiles('image/*', false)
    if (file) pick({ url: file.url, name: file.name })
    setBusy(false)
  }
  const enter = () => { clearTimeout(timer.current); setOpen(true) }
  const leave = () => { timer.current = window.setTimeout(() => { setOpen(false); setGallery(false) }, 150) }
  const images = entries.filter((e) => e.kind === 'image' && e.src !== draft.ref?.url).slice(0, SHOWN)
  return (
    <div className="cr-me-refpick" onPointerEnter={enter} onPointerLeave={leave}>
      <button className="cr-me-round" title={t('me.refUpload')} aria-label={t('me.refUpload')} disabled={busy || full}>
        {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconRefImage />}
      </button>
      {open && !busy && !full && (
        <div className="cr-me-refmenu" role="menu">
          <button role="menuitem" onClick={() => void upload()}><IconUpload size={14} />{t('me.refLocal')}</button>
          <button role="menuitem" onClick={() => { void loadHistory(); setGallery(!gallery) }}><IconHistory size={14} />{t('me.refHistory')}</button>
          {gallery && (
            images.length
              ? (
                <div className="cr-me-refgrid">
                  {images.map((e) => (
                    <button key={e.src} title={e.name} onClick={() => pick({ url: e.src, name: e.name })}><img src={e.src} alt="" loading="lazy" /></button>
                  ))}
                </div>
              )
              : <span className="cr-me-muted">{t('me.refEmpty')}</span>
          )}
        </div>
      )}
    </div>
  )
}
