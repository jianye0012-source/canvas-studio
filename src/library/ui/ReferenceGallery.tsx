import { useReactFlow } from '@xyflow/react'
import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'

import { dropImage } from '../../canvas/placement'
import { addPropHere } from '../../director3d/edit'
import { useDirector } from '../../director3d/store'
import { t } from '../../platform/i18n'
import { readPref, writePref } from '../../platform/gateway/userStore'
import { useEscape } from '../../ui/escape'
import { IconClose, IconSearch } from '../../ui/icons'
import { toast, toastError } from '../../ui/Toast'
import { categoriesOf, hasSensitive, loadGallery, type GalleryItem, type GalleryTag } from '../gallery'

const TAGS: GalleryTag[] = ['pose', 'costume', 'portrait']
const PAGE = 72

/** The picture copied into this app's own files (the full-size original when it can be had, else the shipped thumbnail), so the
 * node holding it also works as a generation reference. */
async function bestImage(item: GalleryItem): Promise<string> {
  const res = await fetch('/api/gallery/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ image: item.image, thumb: item.thumb }) })
  const data = (await res.json()) as { url?: string; error?: string }
  if (!res.ok || !data.url) throw new Error(data.error ?? `HTTP ${res.status}`)
  return data.url
}

export function ReferenceGallery({ onClose }: { onClose: () => void }) {
  const rf = useReactFlow()
  const [items, setItems] = useState<GalleryItem[] | null>(null)
  const [tag, setTag] = useState<GalleryTag>('pose')
  const [category, setCategory] = useState('')
  const [query, setQuery] = useState('')
  const [showSensitive, setShowSensitive] = useState(false)
  const [picked, setPicked] = useState<GalleryItem | null>(null)
  const [shown, setShown] = useState(PAGE)
  const directorOpen = useDirector((s) => !!s.nodeId)
  useEscape(() => (picked ? setPicked(null) : onClose()))

  useEffect(() => { void loadGallery().then(setItems).catch(toastError) }, [])
  useEffect(() => { void readPref('gallery.showSensitive', false).then(setShowSensitive) }, [])
  useEffect(() => { setCategory(''); setPicked(null); setShown(PAGE) }, [tag])
  useEffect(() => setShown(PAGE), [category, query, showSensitive])

  const categories = useMemo(() => (items ? categoriesOf(items, tag) : []), [items, tag])
  const q = query.trim().toLowerCase()
  const filtered = useMemo(() => (items ?? []).filter((i) => (
    i.tag === tag
    && (showSensitive || !i.sensitive)
    && (!category || i.category === category)
    && (!q || i.keywords.toLowerCase().includes(q))
  )), [items, tag, category, showSensitive, q])

  const toggleSensitive = (value: boolean) => { setShowSensitive(value); void writePref('gallery.showSensitive', value) }

  const [inserting, setInserting] = useState(false)

  const insertToCanvas = async (item: GalleryItem) => {
    if (inserting) return
    setInserting(true)
    try {
      const at = rf.screenToFlowPosition({ x: innerWidth / 2, y: innerHeight / 2 })
      dropImage(at, await bestImage(item), item.name)
      toast(t('gallery.insertedCanvas'))
      onClose()
    } catch (e) {
      toastError(e)
      setInserting(false)
    }
  }

  const insertToDirector = async (item: GalleryItem) => {
    let imageUrl: string
    try { imageUrl = await bestImage(item) } catch (e) { toastError(e); return }
    addPropHere('image_board', { imageUrl, label: item.name })
    toast(t('gallery.insertedDirector'))
    setPicked(null)
  }

  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-chars cr-ref-gallery" onClick={(e) => e.stopPropagation()}>
        <header className="cr-chars-head">
          <b>{t('gallery.title')}</b>
          <span className="cr-gen-fill" />
          <button className="cr-chars-icon" title={t('chars.close')} onClick={onClose}><IconClose size={16} /></button>
        </header>
        <div className="cr-ref-tabs">
          {TAGS.map((x) => (
            <button key={x} className={`cr-ref-tab${x === tag ? ' is-active' : ''}`} onClick={() => setTag(x)}>{t(`gallery.tag.${x}`)}</button>
          ))}
        </div>
        <div className="cr-chars-bar">
          <label className="cr-drawer-search cr-chars-search">
            <IconSearch />
            <input placeholder={t('gallery.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          {hasSensitive(tag) && (
            <label className="cr-ref-sensitive">
              <input type="checkbox" checked={showSensitive} onChange={(e) => toggleSensitive(e.target.checked)} />
              <span>{t('gallery.showSensitive')}</span>
            </label>
          )}
          <span className="cr-gen-fill" />
          <span className="cr-ky-hint">{t('kuanyan.dblclickHint')}</span>
        </div>
        <div className="cr-gal-cats">
          <button className={`cr-gal-cat${category ? '' : ' is-active'}`} onClick={() => setCategory('')}>{t('gallery.allCategories')}</button>
          {categories.map((c) => <button key={c} className={`cr-gal-cat${category === c ? ' is-active' : ''}`} onClick={() => setCategory(c)}>{c}</button>)}
        </div>
        <div className="cr-chars-body">
          {!items && <div className="cr-side-empty">{t('gallery.loading')}</div>}
          {items && !filtered.length && <div className="cr-side-empty">{t('gallery.noMatch')}</div>}
          <div className="cr-chars-grid cr-gal-grid">
            {filtered.slice(0, shown).map((i) => (
              <button key={i.id} className={`cr-chars-card cr-gal-card${picked?.id === i.id ? ' is-active' : ''}`} title={i.name} onClick={() => setPicked(i)} onDoubleClick={() => void insertToCanvas(i)}>
                <img src={i.thumb} loading="lazy" />
                <span>{i.name}</span>
              </button>
            ))}
          </div>
          {filtered.length > shown && <button className="cr-chars-reset cr-ref-more" onClick={() => setShown((n) => n + PAGE)}>{t('gallery.loadMore')}</button>}
        </div>
        {picked && (
          <footer className="cr-chars-foot">
            <span className="cr-chars-count">{picked.name}</span>
            <span className="cr-gen-fill" />
            {directorOpen && <button className="cr-chars-ghost" onClick={() => void insertToDirector(picked)}>{t('gallery.toDirector')}</button>}
            <button className="cr-chars-primary" disabled={inserting} onClick={() => void insertToCanvas(picked)}>{t('gallery.toCanvas')}</button>
          </footer>
        )}
      </div>
    </div>,
    document.body,
  )
}
