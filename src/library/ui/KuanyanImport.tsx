import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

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

interface KuanyanJobSource { brandId: string; name: string; status: string }
interface KuanyanJob { id: string; status: string; sources: KuanyanJobSource[]; resultIds: string[] }

const TAG = '款研'
const RETRY_MS = 2000
const MAX_RETRIES = 10
const STEP_BUSY_MS = 2500
const STEP_FAIL_MS = 1500

export function KuanyanImport({ onClose, onInsertCanvas }: { onClose: () => void; onInsertCanvas?: (item: { image: string; name: string }) => void }) {
  const [records, setRecords] = useState<KuanyanRecord[] | null>(null)
  const [online, setOnline] = useState(true)
  const [tries, setTries] = useState(0)
  const [groups, setGroups] = useState<string[]>([])
  const [seasons, setSeasons] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const [group, setGroup] = useState('')
  const [season, setSeason] = useState('')
  const [progress, setProgress] = useState('')
  const [searching, setSearching] = useState(false)
  const [filter, setFilter] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [importing, setImporting] = useState(false)
  const stop = useRef(false)
  useEscape(onClose)

  const load = () => {
    fetch('/api/kuanyan/records')
      .then((r) => r.json())
      .then((d: { records: KuanyanRecord[]; groups: string[]; seasons: string[]; online: boolean }) => {
        setRecords(d.records)
        setOnline(d.online)
        if (d.online) {
          setTries(0)
          setGroups(d.groups)
          setSeasons(d.seasons)
          setGroup((g) => d.groups.includes(g) ? g : (d.groups[0] ?? ''))
          setSeason((s) => s || d.seasons[0] || '')
        }
      })
      .catch(() => { setRecords([]); setOnline(false) })
  }
  useEffect(load, [])
  useEffect(() => {
    if (online || tries >= MAX_RETRIES) return
    const id = setTimeout(() => { setTries((n) => n + 1); load() }, RETRY_MS)
    return () => clearTimeout(id)
  }, [online, tries])
  useEffect(() => {
    stop.current = false
    return () => { stop.current = true }
  }, [])

  const q = filter.trim().toLowerCase()
  const filtered = (records ?? []).filter((r) => !q || [r.title, r.brand, r.group, r.material].some((v) => v?.toLowerCase().includes(q)))
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  const runSearch = async () => {
    const trimmed = query.trim()
    if (!trimmed || !group || !season) return
    setSearching(true)
    setProgress(t('kuanyan.searchSaving'))
    try {
      const res = await fetch('/api/kuanyan/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query: trimmed, group, season }) })
      const data = (await res.json()) as { job?: KuanyanJob; error?: string }
      if (!res.ok || !data.job) throw new Error(data.error ?? t('kuanyan.searchFailed'))
      let failures = 0
      let job = data.job
      while (!stop.current) {
        const done = job.sources.filter((s) => !['pending', 'running'].includes(s.status)).length
        setProgress(t('kuanyan.searchProgress', done, job.sources.length, job.resultIds.length))
        try {
          const stepRes = await fetch(`/api/kuanyan/jobs/${encodeURIComponent(job.id)}/step`, { method: 'POST' })
          const stepData = (await stepRes.json()) as { job?: KuanyanJob; busy?: boolean; error?: string }
          if (!stepRes.ok || !stepData.job) throw new Error(stepData.error ?? t('kuanyan.searchFailed'))
          job = stepData.job
          load()
          failures = 0
          if (job.status === 'completed') { toast(t('kuanyan.searchDone', job.resultIds.length)); break }
          if (stepData.busy) await new Promise((r) => setTimeout(r, STEP_BUSY_MS))
        } catch (e) {
          failures++
          if (failures >= 3) { toastError(e); break }
          await new Promise((r) => setTimeout(r, STEP_FAIL_MS * failures))
        }
      }
    } catch (e) {
      toastError(e)
    } finally {
      setSearching(false)
      setProgress('')
    }
  }

  const importPicked = async () => {
    const chosen = (records ?? []).filter((r) => picked.includes(r.id))
    if (!chosen.length) return
    setImporting(true)
    try {
      await addSubjects(chosen.map((r) => ({
        name: r.title || r.id,
        kind: 'other' as const,
        description: [r.brand, r.group, r.season, r.material].filter(Boolean).join(' · '),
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

  const insertPicked = () => {
    const chosen = (records ?? []).filter((r) => picked.includes(r.id))
    if (!chosen.length || !onInsertCanvas) return
    for (const r of chosen) onInsertCanvas({ image: `/api/kuanyan/image?id=${encodeURIComponent(r.id)}`, name: r.title || r.id })
    toast(t('kuanyan.inserted', chosen.length))
    setPicked([])
  }

  const insertOne = (r: KuanyanRecord) => {
    if (!onInsertCanvas) return
    onInsertCanvas({ image: `/api/kuanyan/image?id=${encodeURIComponent(r.id)}`, name: r.title || r.id })
    toast(t('kuanyan.inserted', 1))
    setPicked((p) => p.filter((x) => x !== r.id))
  }

  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-chars cr-ref-gallery" onClick={(e) => e.stopPropagation()}>
        <header className="cr-chars-head">
          <b>{t('kuanyan.title')}</b>
          <span className="cr-gen-fill" />
          {records !== null && online && ['127.0.0.1', 'localhost'].includes(location.hostname) && (
            <a className="cr-chars-ghost" href="http://127.0.0.1:4175/" target="_blank" rel="noopener noreferrer">{t('kuanyan.openWorkbench')}</a>
          )}
          <button className="cr-chars-icon" title={t('chars.close')} onClick={onClose}><IconClose size={16} /></button>
        </header>
        {online && records !== null && groups.length > 0 && (
          <div className="cr-chars-bar cr-ref-search-bar">
            <input className="cr-drawer-search cr-kuanyan-query" placeholder={t('kuanyan.queryPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} disabled={searching} />
            <select value={group} onChange={(e) => setGroup(e.target.value)} disabled={searching}>
              {groups.map((g) => <option key={g} value={g}>{g}</option>)}
            </select>
            <select value={season} onChange={(e) => setSeason(e.target.value)} disabled={searching}>
              {seasons.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <button className="cr-chars-primary" disabled={searching || !query.trim() || !group || !season} onClick={() => void runSearch()}>{t('kuanyan.startSearch')}</button>
          </div>
        )}
        {online && records !== null && !groups.length && <div className="cr-note">{t('kuanyan.noSearchGroups')}</div>}
        {progress && <div className="cr-note">{progress}</div>}
        <div className="cr-chars-bar">
          <label className="cr-drawer-search cr-chars-search">
            <IconSearch />
            <input placeholder={t('kuanyan.search')} value={filter} onChange={(e) => setFilter(e.target.value)} />
          </label>
        </div>
        <div className="cr-chars-body">
          {records === null && <div className="cr-side-empty">{t('kuanyan.loading')}</div>}
          {records !== null && !online && <div className="cr-side-empty">{t(tries >= MAX_RETRIES ? 'kuanyan.failed' : 'kuanyan.starting')}</div>}
          {records !== null && online && !filtered.length && <div className="cr-side-empty">{t(records.length ? 'kuanyan.noMatch' : groups.length ? 'kuanyan.empty' : 'kuanyan.emptyRecords')}</div>}
          <div className="cr-chars-grid cr-ref-grid">
            {filtered.map((r) => (
              <button key={r.id} className={`cr-chars-card cr-ref-card${picked.includes(r.id) ? ' is-active' : ''}`} title={[r.title, r.material].filter(Boolean).join(' · ')} onClick={() => toggle(r.id)} onDoubleClick={() => insertOne(r)}>
                <img src={`/api/kuanyan/image?id=${encodeURIComponent(r.id)}`} loading="lazy" />
                <span>{r.title || r.id}</span>
                {r.material && <small className="cr-kuanyan-material">{r.material}</small>}
              </button>
            ))}
          </div>
        </div>
        <footer className="cr-chars-foot">
          <span className="cr-chars-count">{t('home.picked', picked.length)}</span>
          <span className="cr-gen-fill" />
          {onInsertCanvas && <button className="cr-chars-ghost" disabled={!picked.length} onClick={insertPicked}>{t('kuanyan.toCanvas')}</button>}
          <button className="cr-chars-primary" disabled={!picked.length || importing} onClick={() => void importPicked()}>{t('kuanyan.import')}</button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
