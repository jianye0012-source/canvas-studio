import { useState } from 'react'

import { t } from '../platform/i18n'
import { ask } from '../platform/llm'
import { Popover } from '../ui/Popover'
import { applyMotion, compilePosecode, PosecodeError, writeMotion } from './posecode'
import { useDirector } from './store'
import { useTimeline } from './timelineState'
import '../styles/director3d.css'

/**
 * AI white-model animation for one character: a sentence becomes a Posecode movement written by the text model, played
 * from the playhead. The script stays editable, so a tweak can be applied again without asking the model.
 */
export function AiMotion({ characterId }: { characterId: string }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [source, setSource] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const put = (code: string) => {
    const { composition, commit, notify } = useDirector.getState()
    if (!composition) return
    const motion = compilePosecode(code)
    const start = Math.min(useTimeline.getState().time, composition.animation.duration)
    commit(applyMotion(composition, characterId, motion, start, t('d3t.mainCamera')))
    useTimeline.getState().set({ open: true })
    notify(t('d3m.motion.applied', motion.duration.toFixed(1)))
    setError(motion.warnings.length ? t('d3m.motion.warnings', motion.warnings.slice(0, 3).join('; ')) : '')
  }
  const generate = async () => {
    setBusy(true)
    setError('')
    try {
      const out = await writeMotion(prompt.trim(), (p, system) => ask(p, system))
      setSource(out.source)
      put(out.source)
    } catch (e) {
      setError(e instanceof PosecodeError ? t('d3m.motion.invalid', e.message) : t('d3m.motion.failed', e instanceof Error ? e.message : String(e)))
    } finally {
      setBusy(false)
    }
  }
  const reapply = () => {
    try {
      put(source)
    } catch (e) {
      setError(e instanceof PosecodeError ? t('d3m.motion.invalid', e.message) : String(e))
    }
  }
  return (
    <>
      <button ref={setAnchor} className="d3t-wide d3m-ai-btn" onClick={() => setOpen(!open)}>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M10 2.5l1.8 4.7 4.7 1.8-4.7 1.8L10 15.5l-1.8-4.7L3.5 9l4.7-1.8zM15.5 13.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
        </svg>
        {t('d3m.motion.button')}
      </button>
      <Popover anchor={anchor} open={open} onClose={() => !busy && setOpen(false)} placement="bottom" className="d3-menu d3m-ai">
        <b>{t('d3m.motion.title')}</b>
        <p>{t('d3m.motion.desc')}</p>
        <label>{t('d3m.motion.prompt')}</label>
        <textarea value={prompt} placeholder={t('d3m.motion.placeholder')} rows={3} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <button className="d3-primary" disabled={busy || !prompt.trim()} onClick={() => void generate()}>
          {busy ? <><span className="cr-spinner cr-spinner-sm" />{t('d3m.ai.generating')}</> : t('d3m.ai.generate')}
        </button>
        {source && (
          <>
            <label>{t('d3m.motion.script')}</label>
            <textarea className="d3m-motion-code" value={source} rows={8} spellCheck={false} onChange={(e) => setSource(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
            <button disabled={busy} onClick={reapply}>{t('d3m.motion.reapply')}</button>
          </>
        )}
        {error && <p className="d3m-motion-error">{error}</p>}
      </Popover>
    </>
  )
}
