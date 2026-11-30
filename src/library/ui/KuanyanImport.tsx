import { useEffect, useState } from 'react'

import { addSubjects } from '../library'
import { addTag } from '../assetFolders'
import { t } from '../../platform/i18n'
import { useEscape } from '../../ui/escape'
import { IconClose, IconSearch } from '../../ui/icons'
import { toast, toastError } from '../../ui/Toast'

interface KuanyanRecord {
  id: string
  kind: string
  title?: string
  group?: string
  season?: string
  brand?: string
  material?: string
}

const TAG = '款研'
const RETRY_MS = 2000
const MAX_RETRIES = 10

export function KuanyanImport({ onClose }: { onClose: () => void }) {
  const [records, setRecords] = useState<KuanyanRecord[] | null>(null)
  const [online, setOnline] = useState(true)
  const [tries, setTries] = useState(0)
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [importing, setImporting] = useState(false)
  useEscape(onClose)

  const load = () => {
    fetch('/api/kuanyan/records')
      .then((r) => r.json())
      .then((d: { records: KuanyanRecord[]; online: boolean }) => { setRecords(d.records); setOnline(d.online); if (d.online) setTries(0) })
      .catch(() => { setRecords([]); setOnline(false) })
  }
  useEffect(load, [])
  useEffect(() => {
    if (online || tries >= MAX_RETRIES) return
    const id = setTimeout(() => { setTries((n) => n + 1); load() }, RETRY_MS)
    return () => clearTimeout(id)
  }, [online, tries])

  const q = query.trim().toLowerCase()
  const filtered = (records ?? []).filter((r) => !q || [r.title, r.brand, r.group, r.material].some((v) => v?.toLowerCase().includes(q)))
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const importPicked = async () => {
    const chosen = (records ?? []).filter((r) => picked.includes(r.id))
    if (!chosen.length) return
    setImporting(true)
    try {
      await addSubjects(chosen.map((r) => ({
        name: r.title || r.id,
        kind: 'other' as const,
        description: [r.brand, r.group, r.season].filter(Boolean).join(' · '),
        image: `/api/kuanyan/image?id=${encodeURIComponent(r.id)}`,
        tags: [TAG],
      })))
      await addTag(TAG)
      toast(t('kuanyan.imported', chosen.length))
      setPicked([])
    } catch (e) {
      toastError(e)
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-chars cr-ref-gallery" onClick={(e) => e.stopPropagation()}>
        <header className="cr-chars-head">
          <b>{t('kuanyan.title')}</b>
          <span className="cr-gen-fill" />
          <button className="cr-chars-icon" title={t('chars.close')} onClick={onClose}><IconClose size={16} /></button>
        </header>
        <div className="cr-chars-bar">
          <label className="cr-drawer-search cr-chars-search">
            <IconSearch />
            <input placeholder={t('kuanyan.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
        </div>
        <div className="cr-chars-body">
          {records === null && <div className="cr-side-empty">{t('kuanyan.loading')}</div>}
          {records !== null && !online && <div className="cr-side-empty">{t(tries >= MAX_RETRIES ? 'kuanyan.failed' : 'kuanyan.starting')}</div>}
          {records !== null && online && !filtered.length && <div className="cr-side-empty">{t('chars.empty')}</div>}
          <div className="cr-chars-grid cr-ref-grid">
            {filtered.map((r) => (
              <button key={r.id} className={`cr-chars-card cr-ref-card${picked.includes(r.id) ? ' is-active' : ''}`} title={r.title} onClick={() => toggle(r.id)}>
                <img src={`/api/kuanyan/image?id=${encodeURIComponent(r.id)}`} loading="lazy" />
                <span>{r.title || r.id}</span>
              </button>
            ))}
          </div>
        </div>
        <footer className="cr-chars-foot">
          <span className="cr-chars-count">{t('home.picked', picked.length)}</span>
          <span className="cr-gen-fill" />
          <button className="cr-chars-primary" disabled={!picked.length || importing} onClick={() => void importPicked()}>{t('kuanyan.import')}</button>
        </footer>
      </div>
    </div>
  )
}
