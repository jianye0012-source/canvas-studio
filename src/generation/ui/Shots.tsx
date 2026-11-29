import { useRef, useState, type KeyboardEvent } from 'react'

import { t } from '../../platform/i18n'
import { modelOf } from '../models'
import { SHOT_MIN, SHOT_STEP, SHOTS_MAX, shotsProblem, shotsTotal, type Shot } from '../shots'
import { kindNode, useReel, type NodeOf } from '../../canvas/store'
import { IconChevron, IconTrash, stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/shots.css'

const IconShots = ({ size = 14 }: { size?: number }) => stroke(size, (
  <>
    <rect x="2.5" y="5" width="6" height="10" rx="1.2" />
    <rect x="11.5" y="5" width="6" height="10" rx="1.2" />
    <path d="M10 3v14" />
  </>
))

const sec = (v: number) => String(Math.round(v * 10) / 10)

const half = (v: number) => Math.round(v / SHOT_STEP) * SHOT_STEP

export function starterShots(duration: number): Shot[] {
  const first = Math.max(SHOT_MIN, half(duration / 2))
  return [{ prompt: '', duration: first }, { prompt: '', duration: Math.max(SHOT_MIN, half(duration - first)) }]
}

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (to < 0 || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

export function ShotsChip({ node }: { node: NodeOf<'video'> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const list = useRef<HTMLOListElement>(null)
  // opening the panel only shows starter shots: the node turns multi-shot on when the user writes the first shot
  const [draft, setDraft] = useState<Shot[] | null>(null)
  const saved = node.data.settings.shots ?? []
  const shots = saved.length ? saved : draft ?? []
  const max = modelOf(node.data.model)?.durations?.[1] ?? 15
  const total = shotsTotal(shots)
  const problem = saved.length ? shotsProblem(saved, max) : null
  const save = (next: Shot[] | undefined) => {
    if (next && !saved.length && !next.some((s) => s.prompt.trim())) return setDraft(next)
    setDraft(null)
    const s = kindNode(node.id, 'video')!.data.settings
    useReel.getState().patch(node.id, { settings: { ...s, shots: next, ...(next ? { duration: Math.min(max, shotsTotal(next)) } : {}) } })
  }
  const toggle = () => {
    if (!saved.length && !draft) setDraft(starterShots(node.data.settings.duration))
    setOpen(!open)
  }
  const edit = (i: number, part: Partial<Shot>) => save(shots.map((s, j) => (j === i ? { ...s, ...part } : s)))
  const room = (i: number) => max - (total - shots[i].duration)
  const add = () => save([...shots, { prompt: '', duration: Math.min(2, half(max - total)) }])
  const focusRow = (i: number) => setTimeout(() => list.current?.querySelectorAll('textarea')[i]?.focus())
  const move = (i: number, to: number) => {
    save(moveItem(shots, i, to))
    focusRow(Math.max(0, Math.min(shots.length - 1, to)))
  }
  const keys = (i: number) => (e: KeyboardEvent) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return
    e.preventDefault()
    move(i, e.key === 'ArrowUp' ? i - 1 : i + 1)
  }
  const canAdd = shots.length < SHOTS_MAX && max - total >= SHOT_MIN
  let at = 0
  return (
    <>
      <button ref={ref} className={`cr-chip${open || saved.length ? ' is-open' : ''}${problem ? ' cr-chip-warn' : ''}`} aria-expanded={open} onClick={toggle}>
        <IconShots />{saved.length ? t('multishot.chipN', saved.length) : t('multishot.chip')}
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-mss">
        <header className="cr-mss-head">
          <strong>{t('multishot.title')}</strong>
          <span className={total > max ? 'is-over' : ''}>{t('multishot.total', sec(total), max)}</span>
        </header>
        <p className="cr-mss-hint">{t('multishot.hint')}</p>
        <ol className="cr-mss-list" ref={list}>
          {shots.map((s, i) => {
            const from = at
            at += s.duration
            return (
              <li key={i} className="cr-ms" onKeyDown={keys(i)}>
                <div className="cr-ms-top">
                  <span className="cr-ms-no">{t('multishot.shot', i + 1)}</span>
                  <span className="cr-ms-time">{sec(from)}–{sec(at)}s</span>
                  <label className="cr-ms-len">
                    {t('multishot.duration')}
                    <input
                      type="number"
                      min={SHOT_MIN}
                      max={room(i)}
                      step={SHOT_STEP}
                      value={s.duration}
                      aria-label={`${t('multishot.shot', i + 1)} ${t('multishot.duration')}`}
                      onChange={(e) => e.target.value && edit(i, { duration: Math.min(room(i), Math.max(SHOT_MIN, Number(e.target.value))) })}
                    />
                    {t('multishot.seconds')}
                  </label>
                  <button className="cr-flip" title={t('multishot.up')} disabled={i === 0} onClick={() => move(i, i - 1)}><IconChevron size={12} /></button>
                  <button title={t('multishot.down')} disabled={i === shots.length - 1} onClick={() => move(i, i + 1)}><IconChevron size={12} /></button>
                  <button title={t('multishot.remove')} disabled={shots.length <= 2} onClick={() => save(shots.filter((_, j) => j !== i))}><IconTrash size={13} /></button>
                </div>
                <textarea rows={2} value={s.prompt} placeholder={t('multishot.placeholder', i + 1)} aria-label={t('multishot.shot', i + 1)} onChange={(e) => edit(i, { prompt: e.target.value })} />
              </li>
            )
          })}
        </ol>
        {problem && <small className="cr-mss-error" role="alert">{problem}</small>}
        <footer className="cr-mss-foot">
          <button className="cr-mss-add" disabled={!canAdd} title={canAdd ? '' : t('multishot.full')} onClick={() => { add(); focusRow(shots.length) }}>+ {t('multishot.add')}</button>
          <button onClick={() => { if (saved.length) save(undefined); else setDraft(null); setOpen(false) }}>{t(saved.length ? 'multishot.off' : 'multishot.close')}</button>
        </footer>
      </Popover>
    </>
  )
}
