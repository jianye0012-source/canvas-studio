import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { askAbout, diffLines, editSection, headings, hunks, parse, pending, quoteToChat, review } from '../screenplay'
import { isKind, useReel, type NodeOf } from '../../canvas/store'
import { IconChevron, IconChevronRight, IconClose } from '../../ui/icons'
import { RichText } from '../../storyboard/ui/RichText'
import { Review, SelectionAsk, type Picked } from './ScreenplayReview'
import '../../styles/storyboard.css'

const label = (name: string) => name || t('screenplay.intro')

export function ScreenplayEditor({ node, onClose }: { node: NodeOf<'script'>; onClose: () => void }) {
  const live = useReel((s) => s.nodes.find((n): n is NodeOf<'script'> => n.id === node.id && isKind(n, 'script'))) ?? node
  const editor = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const list = parse(live.data.text)
  const changed = pending(live)
  const [active, setActive] = useState(list[0]?.name ?? '')
  const [hunk, setAt] = useState(0)
  const [draft, setDraft] = useState<{ name: string; text: string } | null>(null)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [sent, setSent] = useState('')
  const section = list.find((s) => s.name === active)
  const change = changed.find((c) => c.name === active)
  const count = change ? hunks(diffLines(change.before ?? '', change.after ?? '')) : 0
  const at = Math.min(hunk, Math.max(0, count - 1))
  const names = [...list.map((s) => s.name), ...changed.filter((c) => c.after === undefined).map((c) => c.name)]
  const mine = draft?.name === active ? draft : null
  const remote = !!mine && (!!change || section?.body !== mine.text)

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])

  useEffect(() => { body.current?.querySelector(`[data-hunk="${at}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }) }, [at, active])

  const gone = !mine && !names.includes(active)
  useEffect(() => {
    if (gone) open(changed[0]?.name ?? names[0] ?? '')
  }, [gone])

  useEffect(() => {
    if (!sent) return
    const id = setTimeout(() => setSent(''), 3000)
    return () => clearTimeout(id)
  }, [sent])

  const open = (name: string) => { setActive(name); setAt(0); setDraft(null); setPicked(null) }
  const step = (d: number) => {
    if (at + d >= 0 && at + d < count) return setAt(at + d)
    const i = changed.findIndex((c) => c.name === active)
    const next = changed[i < 0 ? (d > 0 ? 0 : changed.length - 1) : (i + d + changed.length) % changed.length]
    if (!next) return
    open(next.name)
    if (d < 0) setAt(hunks(diffLines(next.before ?? '', next.after ?? '')) - 1)
  }
  const jump = (i: number) => body.current?.querySelectorAll('.cr-sp-page h2, .cr-sp-page h3')[i]?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  const type = (md: string) => {
    if (!remote) editSection(live.id, active, md)
    setDraft({ name: active, text: md })
  }
  const keepMine = () => {
    editSection(live.id, active, mine!.text)
    setDraft(null)
  }
  const pick = () => {
    const sel = getSelection()
    const text = sel?.toString().trim()
    if (!sel || !text || !body.current?.contains(sel.anchorNode)) return setPicked(null)
    const rect = sel.getRangeAt(0).getBoundingClientRect()
    setPicked({ text, x: Math.min(Math.max(16, rect.left + rect.width / 2 - 180), innerWidth - 376), y: rect.bottom + 8 })
  }
  const send = (instruction: string) => {
    // the selection stays put until the request is through, so a failure can be retried where it was
    return askAbout(live, label(active), picked!.text, instruction).then(() => {
      setPicked(null)
      setSent(t('screenplay.sent'))
    }, (e) => setSent(e instanceof Error ? e.message : String(e)))
  }
  const add = (instruction: string) => {
    quoteToChat(live, label(active), picked!.text, instruction)
    onClose()
  }

  return createPortal(
    <div className="cr-sp-editor" onKeyDown={(e) => { if (e.key !== 'Escape') e.stopPropagation() }} onPaste={(e) => e.stopPropagation()} onMouseDown={() => setPicked(null)}>
      <header className="cr-sp-head">
        <b>{t('screenplay.kind')} - {live.data.name}</b>
        <span className="cr-gen-fill" />
        <button className="cr-sc-close" title={t('shots.close')} onClick={onClose}><IconClose size={16} /></button>
      </header>
      <div className="cr-sp-main">
        <nav className="cr-sp-toc">
          <h4>{t('screenplay.toc')}</h4>
          {names.map((name) => (
            <div key={name}>
              <button className={`${name === active ? 'is-active' : ''}${changed.some((c) => c.name === name) ? ' is-changed' : ''}`} onClick={() => open(name)}>
                {name === active && <IconChevron />}{label(name)}
              </button>
              {name === active && section && headings(section.body).length > 0 && (
                <div className="cr-sp-outline">
                  <small>{t('screenplay.outline')}</small>
                  {headings(section.body).map((h, i) => <button key={i} onClick={() => jump(i)}>{h}</button>)}
                </div>
              )}
            </div>
          ))}
        </nav>
        <div ref={body} className="cr-sp-body" onMouseUp={pick} onKeyUp={pick}>
          <div className="cr-sp-page">
            <div className="cr-sp-title">
              <p>{label(active)}</p>
              {change && !remote && <button className="cr-sc-ghost" onClick={() => review(live.id, active, false)}>{t('screenplay.rejectSection')}</button>}
              {change && !remote && <button className="cr-sc-ghost" onClick={() => review(live.id, active, true)}>{t('screenplay.acceptSection')}</button>}
            </div>
            {remote && (
              <div className="cr-sp-remote">
                <span>{t('screenplay.remote')}</span>
                <span className="cr-gen-fill" />
                <button className="cr-sc-ghost" onMouseDown={(e) => e.preventDefault()} onClick={keepMine}>{t('screenplay.keepMine')}</button>
                <button className="cr-sc-cta" onMouseDown={(e) => e.preventDefault()} onClick={() => setDraft(null)}>{t('screenplay.loadLatest')}</button>
              </div>
            )}
            {change && !remote ? <Review id={live.id} change={change} at={at} />
              : section || mine
                ? <RichText key={active} className="cr-sp-rich" value={remote ? mine!.text : section!.body} editor={editor} onChange={type} onBlur={() => { if (!remote) setDraft(null) }} />
              : <p className="cr-sp-muted">{t('screenplay.empty')}</p>}
          </div>
        </div>
      </div>
      {changed.length > 0 && (
        <div className="cr-sp-review">
          <button title={t('screenplay.prevChange')} onClick={() => step(-1)}><span className="cr-sp-up"><IconChevronRight /></span></button>
          <span>{changed.findIndex((c) => c.name === active) + 1 || '–'}/{changed.length}</span>
          <button title={t('screenplay.nextChange')} onClick={() => step(1)}><span className="cr-sp-down"><IconChevronRight /></span></button>
          <span className="cr-sp-review-rule" />
          <button className="cr-sc-ghost" onClick={() => review(live.id, null, false)}>{t('screenplay.rejectAll')}</button>
          <button className="cr-sc-cta" onClick={() => review(live.id, null, true)}>{t('screenplay.acceptAll')}</button>
        </div>
      )}
      {picked && <SelectionAsk picked={picked} onAdd={add} onSend={send} />}
      {sent && <div className="cr-sp-sent">{sent}</div>}
    </div>,
    document.body,
  )
}
