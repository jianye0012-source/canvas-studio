import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'

import { Cell, useFlush } from './cell'
import { assetGroups, dialogueOf, findAsset, reconcile, type DialogueLine, type EntityRef } from '../entityRefs'
import { t } from '../../platform/i18n'
import { isChinese, type Script, type Shot } from '../script'
import { useReel } from '../../canvas/store'
import { IconClose, IconPlus } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { assetImage } from '../stages'
import '../../styles/script.css'

interface Span { text: string; asset?: string }

function spans(text: string, refs: EntityRef[]): Span[] {
  const hits: { at: number; end: number; asset: string }[] = []
  for (const r of [...refs].sort((a, b) => b.text.length - a.text.length)) {
    for (let at = text.indexOf(r.text); at >= 0; at = text.indexOf(r.text, at + 1)) {
      const from = at > 0 && /[@＠]/.test(text[at - 1]) ? at - 1 : at
      const end = at + r.text.length
      if (!hits.some((h) => from < h.end && end > h.at)) hits.push({ at: from, end, asset: r.asset })
    }
  }
  hits.sort((a, b) => a.at - b.at)
  const out: Span[] = []
  let pos = 0
  for (const h of hits) {
    if (h.at > pos) out.push({ text: text.slice(pos, h.at) })
    out.push({ text: text.slice(h.at, h.end), asset: h.asset })
    pos = h.end
  }
  if (pos < text.length) out.push({ text: text.slice(pos) })
  return out
}

function Chip({ scriptId, asset, children }: { scriptId: string; asset: string; children: ReactNode }) {
  const image = useReel((s) => assetImage(s.nodes, scriptId, asset))
  return <i className="cr-p2-ref">{children}{image && <img className="cr-p2-ref-peek" src={image} alt="" />}</i>
}

function RefText({ script, scriptId, text, refs }: { script: Script; scriptId: string; text: string; refs: EntityRef[] }) {
  if (!text.trim()) return <span className="cr-sc-plus">+</span>
  return (
    <span className="cr-sc-text">
      {spans(text, refs.filter((r) => findAsset(script, r.asset))).map((s, i) => (s.asset ? <Chip key={i} scriptId={scriptId} asset={s.asset}>{s.text}</Chip> : s.text))}
    </span>
  )
}

interface MentionAreaProps {
  script: Script
  value: string
  placeholder?: string
  autoFocus?: boolean
  onChange: (v: string) => void
  onBlur?: () => void
}

export function MentionArea({ script, value, placeholder, autoFocus, onChange, onBlur }: MentionAreaProps) {
  const area = useRef<HTMLTextAreaElement>(null)
  const [query, setQuery] = useState<{ start: number; text: string } | null>(null)
  const [active, setActive] = useState(-1)
  useEffect(() => {
    if (!autoFocus) return
    const frame = requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(value.length, value.length) })
    return () => cancelAnimationFrame(frame)
  }, [])
  const track = (text: string, caret: number) => {
    const m = /(^|[^A-Za-z0-9])[@＠]([^\s@＠]*)$/.exec(text.slice(0, caret))
    setQuery(m ? { start: caret - m[2].length - 1, text: m[2] } : null)
    setActive(-1)
  }
  const options = query ? assetGroups(script).flatMap(([kind, list]) => list.filter((a) => a.name.trim() && a.name.includes(query.text)).map((a) => ({ kind, a }))) : []
  const pick = (name: string) => {
    if (!query) return
    const end = query.start + 1 + query.text.length
    const next = `${value.slice(0, query.start)}@${name} ${value.slice(end)}`
    onChange(next)
    setQuery(null)
    const caret = query.start + name.length + 2
    requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(caret, caret) })
  }
  return (
    <>
      <textarea
        ref={area}
        value={value}
        placeholder={placeholder}
        onChange={(e) => { onChange(e.target.value); track(e.target.value, e.target.selectionStart) }}
        onKeyDown={(e) => {
          if (options.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
            e.preventDefault()
            setActive(e.key === 'ArrowDown' ? Math.min(active + 1, options.length - 1) : Math.max(-1, active - 1))
          } else if (e.key === 'Enter' && options[active]) {
            e.preventDefault()
            pick(options[active].a.name.trim())
          } else if (e.key === 'Escape' && query) {
            e.stopPropagation()
            setQuery(null)
          }
        }}
        onBlur={() => { if (!query) onBlur?.() }}
      />
      {options.length > 0 && (
        <Popover anchor={area.current} open onClose={() => setQuery(null)} className="cr-zoom-menu cr-mention">
          {options.map(({ kind, a }, i) => (
            <Fragment key={a.id}>
              {options[i - 1]?.kind !== kind && <h5>{t(`sp.role.${kind}`)}</h5>}
              <button className={`cr-mention-row${i === active ? ' is-active' : ''}`} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(a.name.trim())}>
                <span>{a.name}</span>
              </button>
            </Fragment>
          ))}
        </Popover>
      )}
    </>
  )
}

function PlotForm({ script, shot, onSave, close }: { script: Script; shot: Shot; onSave: (part: Partial<Shot>) => void; close: () => void }) {
  const [draft, setDraft] = useState(shot.plot)
  const flush = useFlush(() => { if (draft !== shot.plot) onSave({ plot: draft, plotRefs: reconcile(script, shot.plotRefs, draft) }) })
  const commit = () => { flush(); close() }
  return (
    <div className="cr-sc-form">
      <MentionArea script={script} value={draft} autoFocus placeholder={t('p2.plotPlaceholder')} onChange={setDraft} onBlur={commit} />
      <footer><span>{t('p2.mentionHint')}</span><button className="cr-sc-save" onMouseDown={(e) => e.preventDefault()} onClick={commit}>{t('shots.save')}</button></footer>
    </div>
  )
}

export function PlotCell({ script, scriptId, shot, refs, onSave }: { script: Script; scriptId: string; shot: Shot; refs: EntityRef[]; onSave: (part: Partial<Shot>) => void }) {
  return (
    <Cell label={t('shots.col.plot')} content={<RefText script={script} scriptId={scriptId} text={shot.plot} refs={refs} />}>
      {(close) => <PlotForm script={script} shot={shot} onSave={onSave} close={close} />}
    </Cell>
  )
}

const speakerName = (script: Script, id?: string) => (id ? findAsset(script, id)?.name : undefined)

function linesOf(shot: Shot): DialogueLine[] {
  if (shot.lines) return shot.lines
  const said = shot.dialogue.split('\n').filter((l) => l.trim()).map((text): DialogueLine => ({ text: text.trim(), kind: 'speech' }))
  return [...said, ...(shot.voiceover ?? '').split('\n').filter((l) => l.trim()).map((text): DialogueLine => ({ text: text.trim(), kind: 'voiceover' }))]
}

function LinesForm({ script, shot, onSave, close }: { script: Script; shot: Shot; onSave: (part: Partial<Shot>) => void; close: () => void }) {
  const [lines, setLines] = useState(() => linesOf(shot))
  const flush = useFlush(() => {
    const kept = lines.filter((l) => l.text.trim()).map((l) => ({ ...l, refs: reconcile(script, l.refs, l.text) }))
    if (JSON.stringify(kept) !== JSON.stringify(shot.lines ?? linesOf(shot))) onSave({ lines: kept, ...dialogueOf(script, kept, isChinese(script)) })
  })
  const edit = (i: number, part: Partial<DialogueLine>) => setLines(lines.map((l, j) => (j === i ? { ...l, ...part } : l)))
  const characters = script.characters.filter((c) => c.name.trim())
  return (
    <div className="cr-sc-form cr-p2-lines">
      {!lines.length && <p className="cr-p2-lines-empty">{t('p2.linesEmpty')}</p>}
      {lines.map((l, i) => (
        <div key={i} className="cr-p2-line">
          <div className="cr-p2-line-head">
            <button
              className="cr-p2-kind"
              title={t(l.kind === 'speech' ? 'p2.toVoiceover' : 'p2.toSpeech')}
              onClick={() => edit(i, l.kind === 'speech' ? { kind: 'voiceover', speaker: undefined } : { kind: 'speech' })}
            >{t(l.kind === 'speech' ? 'p2.speech' : 'p2.voiceover')}</button>
            {l.kind === 'speech' && (
              <select value={l.speaker ?? ''} onChange={(e) => edit(i, { speaker: e.target.value || undefined })}>
                <option value="">{t('p2.unbound')}</option>
                {characters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
            <span className="cr-gen-fill" />
            <button className="cr-p2-line-x" title={t('p2.deleteLine')} onClick={() => setLines(lines.filter((_, j) => j !== i))}><IconClose size={12} /></button>
          </div>
          <MentionArea script={script} value={l.text} placeholder={t(l.kind === 'speech' ? 'p2.speechPlaceholder' : 'p2.voiceoverPlaceholder')} onChange={(text) => edit(i, { text })} />
        </div>
      ))}
      <footer>
        <button className="cr-p2-addline" onClick={() => setLines([...lines, { text: '', kind: 'speech' }])}><IconPlus size={12} />{t('p2.speech')}</button>
        <button className="cr-p2-addline" onClick={() => setLines([...lines, { text: '', kind: 'voiceover' }])}><IconPlus size={12} />{t('p2.voiceover')}</button>
        <span className="cr-gen-fill" />
        <button className="cr-sc-save" onMouseDown={(e) => e.preventDefault()} onClick={() => { flush(); close() }}>{t('shots.save')}</button>
      </footer>
    </div>
  )
}

export function DialogueCell({ script, scriptId, shot, onSave }: { script: Script; scriptId: string; shot: Shot; onSave: (part: Partial<Shot>) => void }) {
  const lines = linesOf(shot)
  const colon = isChinese(script) ? '：' : ': '
  const content = lines.length ? (
    <span className="cr-sc-text cr-p2-said">
      {lines.map((l, i) => {
        const who = speakerName(script, l.speaker)
        return (
          <span key={i}>
            {l.kind === 'voiceover' ? `${t('p2.voiceoverTag')} ` : who ? <Chip scriptId={scriptId} asset={l.speaker!}>{who}{colon}</Chip> : null}
            {l.text}
          </span>
        )
      })}
    </span>
  ) : <span className="cr-sc-plus">+</span>
  return (
    <Cell label={t('shots.col.dialogue')} content={content}>
      {(close) => <LinesForm script={script} shot={shot} onSave={onSave} close={close} />}
    </Cell>
  )
}
