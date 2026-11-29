import { useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { shotAssets, type Script, type Shot, type ShotFilter } from '../script'
import { IconClose, IconEye, IconEyeOff } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { updateScript } from '../stages'
import '../../styles/script.css'

const COLUMNS = ['number', 'duration', 'plot', 'assets', 'size', 'lighting', 'emotion', 'dialogue', 'audio', 'camera', 'prompt', 'actions']

const FIELDS = COLUMNS.slice(0, -1)

const WIDTHS: Record<string, string> = {
  number: '64px', duration: '72px', plot: 'minmax(200px, 2.4fr)', assets: '130px', size: '96px', lighting: 'minmax(130px, 1.1fr)',
  emotion: 'minmax(100px, 0.8fr)', dialogue: 'minmax(160px, 1.3fr)', audio: 'minmax(120px, 1fr)', camera: 'minmax(120px, 1fr)', prompt: '110px', actions: '72px',
}

const OPERATORS = ['contains', 'equals', 'gt', 'lt'] as const

const IconColumns = () => (
  <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6">
    <rect x="3" y="3.5" width="14" height="13" rx="2" />
    <path d="M7.7 3.5v13M12.3 3.5v13" />
  </svg>
)

const IconFilter = () => <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round"><path d="M3 4h14l-5.5 6.5V16l-3-1.5v-4z" /></svg>

function valueOf(script: Script, s: Shot, field: string): string {
  if (field === 'assets') return shotAssets(script, s).map((a) => a.name).join(', ')
  if (field === 'prompt') return `${s.imagePrompt}\n${s.videoPrompt}`
  if (field === 'size') return s.shotSize
  return String(s[field as 'number' | 'duration' | 'plot' | 'camera' | 'lighting' | 'emotion' | 'dialogue' | 'audio'] ?? '')
}

function passes(script: Script, s: Shot, f: ShotFilter): boolean {
  const raw = valueOf(script, s, f.field)
  const v = raw.toLowerCase()
  const want = f.value.toLowerCase()
  if (f.op === 'equals') return v === want
  if (f.op === 'gt') return Number(raw) > Number(f.value)
  if (f.op === 'lt') return Number(raw) < Number(f.value)
  return v.includes(want)
}

export const visibleColumns = (script: Script) => COLUMNS.filter((c) => !script.table?.hidden?.includes(c))

export const gridOf = (columns: string[]) => columns.map((c) => WIDTHS[c]).join(' ')

export const filterShots = (script: Script) => script.shots.filter((s) => (script.table?.filters ?? []).every((f) => passes(script, s, f)))

const label = (c: string) => t(`shots.col.${c}`)

function Fields({ nodeId, script }: { nodeId: string; script: Script }) {
  const hidden = script.table?.hidden ?? []
  const set = (next: string[]) => updateScript(nodeId, (s) => ({ ...s, table: { ...s.table, hidden: next } }))
  return (
    <div className="cr-st-panel">
      <header>
        <b>{t('table.visibility')}</b>
        <span className="cr-gen-fill" />
        <button onClick={() => set([])}>{t('table.showAll')}</button>
        <button onClick={() => set(FIELDS.filter((c) => c !== 'number'))}>{t('table.hideAll')}</button>
      </header>
      <div className="cr-st-fields">
        {FIELDS.map((c) => {
          const on = !hidden.includes(c)
          return (
            <button key={c} className={on ? '' : 'is-off'} onClick={() => set(on ? [...hidden, c] : hidden.filter((h) => h !== c))}>
              {on ? <IconEye size={14} /> : <IconEyeOff size={14} />}<span>{label(c)}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function Filters({ nodeId, script }: { nodeId: string; script: Script }) {
  const filters = script.table?.filters ?? []
  const [field, setField] = useState('plot')
  const [op, setOp] = useState<ShotFilter['op']>('contains')
  const [value, setValue] = useState('')
  const set = (next: ShotFilter[]) => updateScript(nodeId, (s) => ({ ...s, table: { ...s.table, filters: next } }))
  const add = () => {
    if (!value.trim()) return
    set([...filters, { field, op, value: value.trim() }])
    setValue('')
  }
  return (
    <div className="cr-st-panel">
      <header>
        <b>{t('table.conditions')}</b>
        <span className="cr-gen-fill" />
        {filters.length > 0 && <button onClick={() => set([])}>{t('table.clearAll')}</button>}
      </header>
      {filters.length > 0 && (
        <div className="cr-st-active">
          {filters.map((f, i) => (
            <div key={`${f.field}-${f.op}-${f.value}-${i}`}>
              <b>{label(f.field)}</b><span>{t(`table.op.${f.op}`)}</span><em>{f.value}</em>
              <button onClick={() => set(filters.filter((_, j) => j !== i))}><IconClose size={12} /></button>
            </div>
          ))}
        </div>
      )}
      <div className="cr-st-new">
        <div>
          <select className="is-grow" value={field} onChange={(e) => setField(e.target.value)}>{FIELDS.map((c) => <option key={c} value={c}>{label(c)}</option>)}</select>
          <select value={op} onChange={(e) => setOp(e.target.value as ShotFilter['op'])}>{OPERATORS.map((o) => <option key={o} value={o}>{t(`table.op.${o}`)}</option>)}</select>
        </div>
        <div>
          <input className="is-grow" value={value} placeholder={t('table.valuePlaceholder')} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') add() }} />
          <button disabled={!value.trim()} onClick={add}>{t('table.add')}</button>
        </div>
      </div>
    </div>
  )
}

export function TableBar({ nodeId, script }: { nodeId: string; script: Script }) {
  const [open, setOpen] = useState<'fields' | 'filter' | null>(null)
  const fields = useRef<HTMLButtonElement>(null)
  const filter = useRef<HTMLButtonElement>(null)
  const toggle = (k: 'fields' | 'filter') => setOpen(open === k ? null : k)
  return (
    <div className="cr-st-bar">
      <button ref={fields} className={open === 'fields' ? 'is-active' : ''} onClick={() => toggle('fields')}><IconColumns />{t('table.fields')}</button>
      <button ref={filter} className={open === 'filter' ? 'is-active' : ''} onClick={() => toggle('filter')}><IconFilter />{t('table.filter')}</button>
      {!!script.table?.filters?.length && <span className="cr-st-count">{t('table.filtered', filterShots(script).length, script.shots.length)}</span>}
      <Popover anchor={open === 'fields' ? fields.current : filter.current} open={!!open} onClose={() => setOpen(null)} placement="bottom" className="cr-st-pop">
        {open === 'fields' ? <Fields nodeId={nodeId} script={script} /> : <Filters nodeId={nodeId} script={script} />}
      </Popover>
    </div>
  )
}
