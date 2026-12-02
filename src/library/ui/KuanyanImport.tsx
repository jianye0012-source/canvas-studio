import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { addSubjects } from '../library'
import { addTag } from '../assetFolders'
import { t } from '../../platform/i18n'
import { useEscape } from '../../ui/escape'
import { IconClose, IconSearch } from '../../ui/icons'
import { toast, toastError } from '../../ui/Toast'

interface KuanyanItem {
  id: string
  title: string
  brand: string
  group: string
  season: string
  material: string
  image: string
}

interface KuanyanSearch { id: string; query: string; group: string; season: string; status: string; createdAt: string; itemIds: string[] }

interface KuanyanJobSource { brandId: string; name: string; status: string }
interface KuanyanJob { id: string; status: string; sources: KuanyanJobSource[]; resultIds: string[] }

const TAG = '款研'
const RETRY_MS = 2000
const MAX_RETRIES = 10
const STEP_BUSY_MS = 2500
const STEP_FAIL_MS = 1500

const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

const dayLabel = (iso: string) => dayKey(new Date(iso))

function byDay(searches: KuanyanSearch[]): [string, KuanyanSearch[]][] {
  const days = new Map<string, KuanyanSearch[]>()
  for (const s of searches) {
    const label = dayLabel(s.createdAt)
    days.set(label, [...(days.get(label) ?? []), s])
  }
  return [...days]
}

const timeOf = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

async function persist(ids: string[]): Promise<KuanyanItem[]> {
  const res = await fetch('/api/kuanyan/persist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids }) })
  const data = (await res.json()) as { items?: KuanyanItem[]; error?: string }
  if (!res.ok || !data.items) throw new Error(data.error ?? t('kuanyan.searchFailed'))
  return data.items
}

export function KuanyanImport({ onClose, onInsertCanvas }: { onClose: () => void; onInsertCanvas?: (item: { image: string; name: string }) => void }) {
  const [records, setRecords] = useState<KuanyanItem[] | null>(null)
  const [searches, setSearches] = useState<KuanyanSearch[]>([])
  const [active, setActive] = useState('')
  const [expanded, setExpanded] = useState<string[] | null>(null)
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
  const [busy, setBusy] = useState(false)
  const stop = useRef(false)
  useEscape(onClose)

  const load = () => {
    fetch('/api/kuanyan/records')
      .then((r) => r.json())
      .then((d: { records: KuanyanItem[]; searches: KuanyanSearch[]; groups: string[]; seasons: string[]; online: boolean }) => {
        setRecords(d.records)
        setSearches(d.searches)
        setOnline(d.online)
        if (d.online) {
          setTries(0)
          setGroups(d.groups)
          setSeasons(d.seasons)
          setGroup((g) => d.groups.includes(g) ? g : (d.groups[0] ?? ''))
          setSeason((s) => s || d.seasons[0] || '')
        }
      })
      .catch(() => { setRecords((r) => r ?? []); setOnline(false) })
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

  const byId = new Map((records ?? []).map((r) => [r.id, r]))
  const current = searches.find((s) => s.id === active)
  const scope = active ? (current?.itemIds ?? []).flatMap((id) => byId.get(id) ?? []) : (records ?? [])
  const q = filter.trim().toLowerCase()
  const filtered = scope.filter((r) => !q || [r.title, r.brand, r.group, r.material].some((v) => v?.toLowerCase().includes(q)))
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const days = byDay(searches)
  const activeDay = current ? dayLabel(current.createdAt) : ''
  const isOpen = (label: string) => (expanded ? expanded.includes(label) : label === days[0]?.[0]) || label === activeDay
  const toggleDay = (label: string) => {
    const now = days.map(([l]) => l).filter(isOpen)
    setExpanded(now.includes(label) ? now.filter((l) => l !== label) : [...now, label])
    if (label === activeDay && now.includes(label)) setActive('')
  }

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
      setActive(job.id)
      load()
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
    if (!picked.length) return
    setBusy(true)
    try {
      const chosen = await persist(picked)
      await addSubjects(chosen.map((r) => ({
        name: r.title || r.id,
        kind: 'other' as const,
        description: [r.brand, r.group, r.season, r.material].filter(Boolean).join(' · '),
        image: r.image,
        tags: [TAG],
      })))
      await addTag(TAG)
      toast(t('kuanyan.imported', chosen.length))
      setPicked([])
    } catch (e) {
      toastError(e)
    } finally {
      setBusy(false)
    }
  }

  const insert = async (ids: string[]) => {
    if (!ids.length || !onInsertCanvas) return
    setBusy(true)
    try {
      const chosen = await persist(ids)
      for (const r of chosen) onInsertCanvas({ image: r.image, name: r.title || r.id })
      toast(t('kuanyan.inserted', chosen.length))
      setPicked((p) => p.filter((x) => !ids.includes(x)))
    } catch (e) {
      toastError(e)
    } finally {
      setBusy(false)
    }
  }

  const note = records !== null && !online ? t(tries >= MAX_RETRIES ? 'kuanyan.offline' : 'kuanyan.starting') : ''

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
            <input className="cr-kuanyan-query" placeholder={t('kuanyan.queryPlaceholder')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !searching) void runSearch() }} disabled={searching} />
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
        {note && <div className="cr-note">{note}</div>}
        {progress && <div className="cr-note">{progress}</div>}
        <div className="cr-ky-main">
          <aside className="cr-ky-side">
            <button className={`cr-ky-entry${active ? '' : ' is-active'}`} onClick={() => setActive('')}>
              <b>{t('kuanyan.all')}</b>
              <small>{t('kuanyan.count', records?.length ?? 0)}</small>
            </button>
            <div className="cr-ky-day">{t('kuanyan.history')}</div>
            {!searches.length && <div className="cr-ky-none">{t('kuanyan.noHistory')}</div>}
            {days.map(([label, list]) => (
              <div key={label}>
                <button className={`cr-ky-fold${isOpen(label) ? ' is-open' : ''}`} onClick={() => toggleDay(label)}>
                  <span>{isOpen(label) ? '▾' : '▸'}</span>{label}<small>{list.length}</small>
                </button>
                {isOpen(label) && list.map((s) => (
                  <button key={s.id} className={`cr-ky-entry${s.id === active ? ' is-active' : ''}`} title={s.query} onClick={() => setActive(s.id)}>
                    <b>{s.query}</b>
                    <small>
                      {[s.group, s.season, t('kuanyan.count', s.itemIds.length), timeOf(s.createdAt)].filter(Boolean).join(' · ')}
                      {s.status !== 'completed' && <em>{t('kuanyan.running')}</em>}
                    </small>
                  </button>
                ))}
              </div>
            ))}
          </aside>
          <div className="cr-ky-content">
            <div className="cr-chars-bar">
              <label className="cr-drawer-search cr-chars-search">
                <IconSearch />
                <input placeholder={t('kuanyan.search')} value={filter} onChange={(e) => setFilter(e.target.value)} />
              </label>
              {onInsertCanvas && <span className="cr-ky-hint">{t('kuanyan.dblclickHint')}</span>}
            </div>
            <div className="cr-chars-body">
              {records === null && <div className="cr-side-empty">{t('kuanyan.loading')}</div>}
              {records !== null && !filtered.length && <div className="cr-side-empty">{t(scope.length ? 'kuanyan.noMatch' : active ? 'kuanyan.searchEmpty' : groups.length ? 'kuanyan.empty' : 'kuanyan.emptyRecords')}</div>}
              <div className="cr-chars-grid cr-gal-grid">
                {filtered.map((r) => (
                  <button key={r.id} className={`cr-chars-card cr-gal-card cr-ky-card${picked.includes(r.id) ? ' is-active' : ''}`} title={[r.title, r.brand, r.material].filter(Boolean).join(' · ')} onClick={() => toggle(r.id)} onDoubleClick={() => void insert([r.id])}>
                    <img src={r.image} loading="lazy" />
                    <span>{r.title || r.id}</span>
                    {(r.brand || r.material) && <small className="cr-kuanyan-material">{[r.brand, r.material].filter(Boolean).join(' · ')}</small>}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <footer className="cr-chars-foot">
          <span className="cr-chars-count">{t('home.picked', picked.length)}</span>
          <span className="cr-gen-fill" />
          {onInsertCanvas && <button className="cr-chars-ghost" disabled={!picked.length || busy} onClick={() => void insert(picked)}>{t('kuanyan.toCanvas')}</button>}
          <button className="cr-chars-primary" disabled={!picked.length || busy} onClick={() => void importPicked()}>{t('kuanyan.import')}</button>
        </footer>
      </div>
    </div>,
    document.body,
  )
}
