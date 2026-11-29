import { useEffect, useRef, useState } from 'react'

import { composePrompts, promptState } from '../compose'
import { assetGroups, reconcile } from '../entityRefs'
import { t } from '../../platform/i18n'
import { clampDuration, SHOT_MAX, SHOT_MIN, shotKey, signature, type Script, type Shot } from '../script'
import { IconCheck, IconEye, IconMore, IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { Cell, useFlush } from './cell'
import { MentionArea } from './RefCells'
import '../../styles/script.css'

export const ROW_COLORS: Record<string, string> = { red: '#f76560', yellow: '#fbbf24', green: '#3ecf8e', blue: '#38bdf8', gray: '#a8a8a8' }

const Value = ({ text }: { text: string }) => (text.trim() ? <span className="cr-sc-text">{text}</span> : <span className="cr-sc-plus">+</span>)

function TextForm({ value, tips, onSave, close }: { value: string; tips?: string[]; onSave: (v: string) => void; close: () => void }) {
  const [draft, setDraft] = useState(value)
  const flush = useFlush(() => { if (draft !== value) onSave(draft) })
  const commit = () => { flush(); close() }
  const area = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const frame = requestAnimationFrame(() => area.current?.focus())
    return () => cancelAnimationFrame(frame)
  }, [])
  return (
    <div className="cr-sc-form">
      <textarea ref={area} value={draft} onChange={(e) => setDraft(e.target.value)} onBlur={() => commit()} onFocus={(e) => e.currentTarget.setSelectionRange(draft.length, draft.length)} />
      {tips && (
        <div className="cr-sc-tips">
          {tips.map((tip) => <button key={tip} onMouseDown={(e) => e.preventDefault()} onClick={() => setDraft(draft ? `${draft}${/[㐀-鿿]/.test(tip) ? '，' : ', '}${tip}` : tip)}>{tip}</button>)}
        </div>
      )}
      <footer><span>{t('shots.autoSave')}</span><button className="cr-sc-save" onMouseDown={(e) => e.preventDefault()} onClick={() => commit()}>{t('shots.save')}</button></footer>
    </div>
  )
}

export function TextCell({ label, value, tips, onSave }: { label: string; value: string; tips?: string[]; onSave: (v: string) => void }) {
  return (
    <Cell label={label} content={<Value text={value} />}>
      {(close) => <TextForm value={value} tips={tips} onSave={onSave} close={close} />}
    </Cell>
  )
}

function DurationForm({ value, onSave, close }: { value: number; onSave: (v: number) => void; close: () => void }) {
  const [draft, setDraft] = useState(String(value))
  const flush = useFlush(() => {
    const v = Number(draft.trim())
    if (draft.trim() && Number.isFinite(v) && clampDuration(v) !== value) onSave(clampDuration(v))
  })
  const commit = () => { flush(); close() }
  return (
    <div className="cr-sc-form">
      <input
        type="number"
        autoFocus
        min={SHOT_MIN}
        max={SHOT_MAX}
        step={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => { if (e.key === 'Enter') commit() }}
      />
      <footer><span>{t('sp.durationHint', SHOT_MIN, SHOT_MAX)}</span><button className="cr-sc-save" onMouseDown={(e) => e.preventDefault()} onClick={commit}>{t('shots.save')}</button></footer>
    </div>
  )
}

export function DurationCell({ value, onSave }: { value: number; onSave: (v: number) => void }) {
  const shown = Math.max(SHOT_MIN, value)
  return (
    <Cell label={t('shots.col.duration')} className="cr-sc-center" content={<b className="cr-sc-dur">{shown}s</b>}>
      {(close) => <DurationForm value={shown} onSave={onSave} close={close} />}
    </Cell>
  )
}

export function SizeCell({ value, options, onSave }: { value: string; options: string[]; onSave: (v: string) => void }) {
  return (
    <Cell label={t('shots.col.size')} className="cr-sc-center" content={<Value text={value} />}>
      {(close) => (
        <div className="cr-sc-form cr-sc-sizes">
          <div className="cr-sc-chips">
            {options.map((o) => <button key={o} className={o === value ? 'is-active' : ''} onClick={() => { onSave(o === value ? '' : o); close() }}>{o}</button>)}
          </div>
          <input
            placeholder={t('shots.customSize')}
            defaultValue={options.includes(value) ? '' : value}
            onKeyDown={(e) => { if (e.key === 'Enter') { onSave(e.currentTarget.value.trim()); close() } }}
          />
        </div>
      )}
    </Cell>
  )
}

export function AssetsCell({ script, shot, onSave }: { script: Script; shot: Shot; onSave: (part: Partial<Shot>) => void }) {
  const fields = { character: 'characters', scene: 'scenes', prop: 'props' } as const
  const picked = (kind: keyof typeof fields) => shot[fields[kind]] ?? []
  const names = assetGroups(script).flatMap(([kind, list]) => list.filter((a) => picked(kind).some((r) => r === a.id || r === a.name)).map((a) => a.name))
  const toggle = (kind: keyof typeof fields, id: string, name: string) => {
    const list = picked(kind)
    const has = list.some((r) => r === id || r === name)
    onSave({ [fields[kind]]: has ? list.filter((r) => r !== id && r !== name) : [...list, id] })
  }
  return (
    <Cell label={t('shots.col.assets')} content={names.length ? <span className="cr-sc-tags">{names.map((n) => <i key={n}>{n}</i>)}</span> : <span className="cr-sc-plus">+</span>}>
      {() => (
        <div className="cr-sc-form cr-sc-assetpick">
          {assetGroups(script).map(([kind, list]) => (
            <section key={kind}>
              <h5>{t(`shots.kind.${kind}`)}</h5>
              {list.length ? list.map((a) => {
                const on = picked(kind).some((r) => r === a.id || r === a.name)
                return (
                  <button key={a.id} className={on ? 'is-active' : ''} onClick={() => toggle(kind, a.id, a.name)}>
                    <span className="cr-sc-box">{on && <IconCheck size={12} />}</span>{a.name || t('shots.unnamed')}
                  </button>
                )
              }) : <p>{t('shots.noKind')}</p>}
            </section>
          ))}
        </div>
      )}
    </Cell>
  )
}

function PromptForm({ nodeId, script, shot, onSave }: { nodeId: string; script: Script; shot: Shot; onSave: (part: Partial<Shot>) => void }) {
  const [image, setImage] = useState(shot.imagePrompt)
  const [video, setVideo] = useState(shot.videoPrompt)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const changed = image !== shot.imagePrompt || video !== shot.videoPrompt
  const flush = useFlush(() => {
    if (changed) onSave({
      imagePrompt: image,
      videoPrompt: video,
      imageRefs: reconcile(script, shot.imageRefs, image),
      videoRefs: reconcile(script, shot.videoRefs, video),
      composed: signature(shot),
    })
  })
  const recompose = () => {
    flush()
    setBusy(true)
    setError('')
    composePrompts(nodeId, [shotKey(shot)], true).catch((e) => setError(e instanceof Error ? e.message : String(e))).finally(() => setBusy(false))
  }
  return (
    <div className="cr-sc-form cr-sc-promptform">
      <h5>{t('shots.promptTitle', shot.number)}</h5>
      <label>{t('shots.imagePrompt')}</label>
      <MentionArea script={script} value={image} onChange={setImage} />
      <label>{t('shots.videoPrompt')}</label>
      <MentionArea script={script} value={video} onChange={setVideo} />
      <footer>
        <span className={error ? 'is-error' : ''}>{error || (promptState(shot) === 'stale' ? t('shots.staleHint') : t('shots.autoSave'))}</span>
        <button className="cr-sc-save" disabled={busy || !shot.plot.trim()} onClick={recompose}>{busy ? t('shots.composing') : t('shots.recompose')}</button>
      </footer>
    </div>
  )
}

export function PromptCell({ nodeId, script, shot, onSave }: { nodeId: string; script: Script; shot: Shot; onSave: (part: Partial<Shot>) => void }) {
  const state = promptState(shot)
  return (
    <Cell
      label={t('shots.col.prompt')}
      className={`cr-sc-center cr-sc-prompt is-${state}`}
      content={state === 'empty' ? t('shots.promptPending') : state === 'stale' ? t('shots.promptStale') : <IconEye />}
    >
      {() => <PromptForm key={shot.imagePrompt + shot.videoPrompt} nodeId={nodeId} script={script} shot={shot} onSave={onSave} />}
    </Cell>
  )
}

export function RowMenu({ shot, onColor, onDelete }: { shot: Shot; onColor: (c: string | undefined) => void; onDelete: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const close = () => { setOpen(false); setConfirm(false) }
  return (
    <>
      <button ref={ref} className="cr-sc-cell cr-sc-center" title={t('shots.rowMenu')} onClick={() => setOpen(true)}><IconMore /></button>
      <Popover anchor={ref.current} open={open} onClose={close} placement="bottom" className="cr-sc-pop cr-sc-rowmenu">
        {confirm ? (
          <div className="cr-sc-confirm">
            <b>{t('shots.deleteConfirm', shot.number)}</b>
            <p>{t('shots.deleteDetail')}</p>
            <footer><button onClick={close}>{t('shots.cancel')}</button><button className="is-danger" onClick={() => { close(); onDelete() }}>{t('shots.confirm')}</button></footer>
          </div>
        ) : (
          <>
            <h5>{t('shots.pickColor')}</h5>
            <div className="cr-sc-swatches">
              <button className={`is-none${shot.color ? '' : ' is-active'}`} title={t('shots.clearColor')} onClick={() => { onColor(undefined); close() }} />
              {Object.entries(ROW_COLORS).map(([name, c]) => (
                <button
                  key={name}
                  className={shot.color === name ? 'is-active' : ''}
                  style={{ background: c }}
                  title={t('shots.markColor', t(`shots.color.${name}`))}
                  onClick={() => { onColor(name); close() }}
                />
              ))}
            </div>
            <button className="cr-sc-delete" onClick={() => setConfirm(true)}><IconTrash />{t('shots.deleteRow')}</button>
          </>
        )}
      </Popover>
    </>
  )
}
