import { useRef, useState, type DragEvent } from 'react'

import { DOC_MAX_MB, DOC_TYPES, extOf, httpLink, readDocument, type Attachment } from '../attachment'
import { t } from '../../platform/i18n'
import { useReel, type NodeOf } from '../../canvas/store'
import { IconClose, IconLink, IconUpload, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/generation.css'

const IconPaperclip = ({ size = 14 }: { size?: number }) => stroke(size, <path d="M15.5 9.5l-5.8 5.8a3.6 3.6 0 01-5.1-5.1l6.4-6.4a2.4 2.4 0 013.4 3.4l-6.3 6.3a1.2 1.2 0 01-1.7-1.7l5.6-5.6" />)

function useAttachment(node: NodeOf<'video'>) {
  const value = node.data.settings.attachment
  const set = (attachment?: Attachment) => useReel.getState().patch(node.id, { settings: { ...node.data.settings, attachment } })
  return [value, set] as const
}

function DocChip({ node }: { node: NodeOf<'video'> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [value, set] = useAttachment(node)
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const blocked = value?.kind === 'link'
  const file = value?.kind === 'file' ? value : null
  const take = async (f?: File) => {
    if (!f || busy) return
    if (!DOC_TYPES.includes(extOf(f.name))) return setError(t('att.unsupported'))
    if (f.size > DOC_MAX_MB * 1024 * 1024) return setError(t('att.tooLarge', `${DOC_MAX_MB}MB`))
    setBusy(true)
    setError('')
    try {
      set({ kind: 'file', name: f.name, text: await readDocument(f) })
      setOpen(false)
    } catch {
      setError(t('att.failed'))
    }
    setBusy(false)
  }
  const drop = (e: DragEvent) => { e.preventDefault(); void take(e.dataTransfer.files[0]) }
  return (
    <>
      <button
        ref={ref}
        className={`cr-chip${file ? ' cr-chip-op' : ''}${open ? ' is-open' : ''}`}
        disabled={blocked}
        title={blocked ? t('att.either') : file ? t('att.reupload') : undefined}
        onClick={() => setOpen(!open)}
      >
        <IconPaperclip />{file ? <span className="cr-att-name">{file.name}</span> : t('att.doc')}
        {file && <span className="cr-chip-x" title={t('att.remove')} onClick={(e) => { e.stopPropagation(); set(undefined) }}><IconClose size={10} /></span>}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-att-pop">
        <input ref={input} type="file" hidden accept={DOC_TYPES.map((x) => `.${x}`).join(',')} onChange={(e) => { void take(e.currentTarget.files?.[0]); e.currentTarget.value = '' }} />
        <button className="cr-att-drop" disabled={busy} onClick={() => input.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={drop}>
          <IconUpload size={22} />
          <b>{busy ? t('att.reading') : t('att.uploadTitle')}</b>
          <small>{t('att.hint', DOC_TYPES.map((x) => x.toUpperCase()).join(' / '), `${DOC_MAX_MB}MB`)}</small>
        </button>
        {file && <div className="cr-att-file"><IconPaperclip size={12} /><span>{file.name}</span></div>}
        {error && <p className="cr-att-error">{error}</p>}
      </Popover>
    </>
  )
}

function LinkChip({ node }: { node: NodeOf<'video'> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [value, set] = useAttachment(node)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const blocked = value?.kind === 'file'
  const link = value?.kind === 'link' ? value : null
  const add = () => {
    const url = httpLink(text)
    if (!url) return setError(t('att.invalidLink'))
    set({ kind: 'link', name: url })
    setText('')
    setError('')
    setOpen(false)
  }
  return (
    <>
      <button
        ref={ref}
        className={`cr-chip${link ? ' cr-chip-op' : ''}${open ? ' is-open' : ''}`}
        disabled={blocked}
        title={blocked ? t('att.either') : link ? t('att.editLink') : undefined}
        onClick={() => { setText(link?.name ?? ''); setOpen(!open) }}
      >
        <IconLink size={14} />{link ? <span className="cr-att-name">{link.name}</span> : t('att.link')}
        {link && <span className="cr-chip-x" title={t('att.removeLink')} onClick={(e) => { e.stopPropagation(); set(undefined) }}><IconClose size={10} /></span>}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-att-pop">
        <form className="cr-att-link" onSubmit={(e) => { e.preventDefault(); add() }}>
          <input autoFocus value={text} placeholder={t('att.paste')} onChange={(e) => { setText(e.target.value); setError('') }} />
          <button type="submit" disabled={!text.trim()}>{t('att.add')}</button>
        </form>
        {error && <p className="cr-att-error">{error}</p>}
      </Popover>
    </>
  )
}

export function AttachmentChips({ node }: { node: NodeOf<'video'> }) {
  return <><DocChip node={node} /><LinkChip node={node} /></>
}
