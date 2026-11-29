import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import '../styles/fonts.css'
import { t } from '../platform/i18n'
import { FONT } from '../timeline/text'
import { IconCheck, IconChevron, IconSearch, IconUpload, stroke } from '../ui/icons'
import { Popover } from '../ui/Popover'
import { toast } from '../ui/Toast'
import { checkSystem, loadCatalog, loadFonts, markRecent, querySystem, retryDownload, togglePin, uploadFont, useFonts, type Font } from './library'

type Category = 'all' | 'pinned' | 'recent' | 'recommended' | 'system' | 'uploaded'

const CATEGORIES: Category[] = ['all', 'pinned', 'recent', 'recommended', 'system', 'uploaded']
const ROW = 40
const HEIGHT = 300
const OVERSCAN = 8

const IconPin = () => stroke(14, <path d="M7.5 3.5h5l-.8 4.5 2.8 2.8v1.2h-9v-1.2L8.3 8zM10 12v4.5" />)

const cssFamily = (family: string) => (family ? `"${family}", ${FONT}` : FONT)
const label = (family: string, fonts: Font[]) => (family ? fonts.find((f) => f.family === family)?.label ?? family : t('edit.font.default'))

function Row({ family, selected, pinned, onPick }: { family: string; selected: boolean; pinned: boolean; onPick: (family: string) => void }) {
  const fonts = useFonts((s) => s.fonts)
  const hosted = fonts.some((f) => f.family === family)
  const loaded = useFonts((s) => !hosted || s.loaded.has(family))
  useEffect(() => { if (hosted) void loadFonts([family]) }, [hosted, family])
  return (
    <div className={`cr-font-row${selected ? ' is-active' : ''}`} onClick={() => onPick(family)}>
      <span className={loaded ? '' : 'is-loading'} style={{ fontFamily: cssFamily(family) }}>{label(family, fonts)}</span>
      {family && (
        <button className={`cr-font-pin${pinned ? ' is-on' : ''}`} title={t(pinned ? 'fonts.unpin' : 'fonts.pin')} onClick={(e) => { e.stopPropagation(); togglePin(family) }}><IconPin /></button>
      )}
      {selected && <IconCheck size={16} />}
    </div>
  )
}

function DownloadNote() {
  const { ready, total, downloading, error } = useFonts((s) => s.download)
  if (downloading) {
    return (
      <div className="cr-font-progress">
        <span>{t('fonts.downloading', ready, total)}</span>
        <div><i style={{ width: `${(100 * ready) / Math.max(total, 1)}%` }} /></div>
      </div>
    )
  }
  if (!error) return null
  return (
    <div className="cr-font-note cr-font-failed" title={error}>
      <span>{t('fonts.downloadFailed', total - ready)}</span>
      <button onClick={() => void retryDownload().catch(() => toast(t('fonts.downloadFailed', total - ready), true))}>{t('fonts.retry')}</button>
    </div>
  )
}

function Library({ value, onPick }: { value: string; onPick: (family: string) => void }) {
  const fonts = useFonts((s) => s.fonts)
  const system = useFonts((s) => s.system)
  const access = useFonts((s) => s.access)
  const pinned = useFonts((s) => s.pinned)
  const recent = useFonts((s) => s.recent)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<Category>('all')
  const [menu, setMenu] = useState(false)
  const [ready, setReady] = useState(false)
  const [top, setTop] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const cats = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void Promise.allSettled([loadCatalog(), checkSystem()]).then(() => setReady(true))
  }, [])

  const items = useMemo(() => {
    const own = (source: string) => fonts.filter((f) => f.source === source).map((f) => f.family)
    const groups: Record<Category, string[]> = {
      all: ['', ...pinned, ...own('uploaded'), ...own('bundled'), ...system],
      pinned, recent, recommended: own('bundled'), system, uploaded: own('uploaded'),
    }
    const q = query.trim().toLowerCase()
    return [...new Set(groups[category])].filter((f) => `${label(f, fonts)} ${f}`.toLowerCase().includes(q))
  }, [fonts, system, pinned, recent, category, query])

  useLayoutEffect(() => {
    const at = items.indexOf(value)
    if (ready && at >= 0 && list.current) list.current.scrollTop = Math.max(0, at * ROW - (HEIGHT - ROW) / 2)
  }, [ready])

  const upload = async (picked: File | undefined) => {
    if (!picked) return
    try {
      const family = await uploadFont(picked)
      setCategory('uploaded')
      onPick(family)
    } catch (e) {
      toast(t('fonts.uploadFailed', String((e as Error).message)), true)
    }
  }

  const first = Math.max(0, Math.floor(top / ROW) - OVERSCAN)
  const last = Math.min(items.length, Math.ceil((top + HEIGHT) / ROW) + OVERSCAN)
  const askSystem = access === 'prompt' && (category === 'all' || category === 'system')
  return (
    <div className="cr-font-lib" role="dialog" onPointerDown={(e) => { if (menu && !cats.current?.contains(e.target as Node)) setMenu(false) }}>
      <label className="cr-font-search">
        <IconSearch size={14} />
        <input autoFocus value={query} placeholder={t('fonts.search')} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
      </label>
      <div className="cr-font-bar">
        <div ref={cats} className="cr-font-cat">
          <button className="cr-font-cat-btn" onClick={() => setMenu(!menu)}>{t(`fonts.${category}`)}<span className={menu ? 'is-open' : ''}><IconChevron /></span></button>
          {menu && (
            <div className="cr-font-cats">
              {CATEGORIES.map((c) => (
                <button key={c} onClick={() => { setCategory(c); setMenu(false); setTop(0); list.current?.scrollTo(0, 0) }}>
                  {t(`fonts.${c}`)}
                  {c === category && <IconCheck />}
                </button>
              ))}
            </div>
          )}
        </div>
        <button className="cr-font-upload" title={t('fonts.uploadHint')} onClick={() => file.current?.click()}><IconUpload size={14} />{t('fonts.upload')}</button>
        <input ref={file} type="file" accept=".ttf,.otf,.woff2" hidden onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      <DownloadNote />
      {askSystem && <button className="cr-font-access" onClick={() => void querySystem()}>{t('fonts.allowSystem')}</button>}
      {category === 'system' && access !== 'granted' && access !== 'prompt' && <div className="cr-font-note">{t('fonts.systemFallback')}</div>}
      <div ref={list} className="cr-font-list" onScroll={(e) => setTop(e.currentTarget.scrollTop)}>
        {!ready ? <div className="cr-font-empty">…</div> : !items.length ? <div className="cr-font-empty">{t('fonts.empty')}</div> : (
          <div style={{ height: items.length * ROW }}>
            {items.slice(first, last).map((f, i) => (
              <div key={f} className="cr-font-slot" style={{ top: (first + i) * ROW }}>
                <Row family={f} selected={f === value} pinned={pinned.includes(f)} onPick={onPick} />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export function FontPicker({ value, onChange, className, width }: { value?: string; onChange: (family: string | undefined) => void; className: string; width?: number }) {
  const fonts = useFonts((s) => s.fonts)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  useEffect(() => { void loadFonts([value]) }, [value])
  const pick = (family: string) => {
    setOpen(false)
    if (family) markRecent(family)
    onChange(family || undefined)
  }
  return (
    <>
      <button ref={ref} className={`cr-font-trigger ${className}`} style={{ width }} onClick={() => setOpen(!open)}><span>{label(value ?? '', fonts)}</span><IconChevron size={16} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-font-pop">
        <Library value={value ?? ''} onPick={pick} />
      </Popover>
    </>
  )
}
