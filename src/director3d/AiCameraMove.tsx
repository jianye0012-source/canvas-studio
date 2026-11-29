import { useState } from 'react'

import { t } from '../platform/i18n'
import { Popover } from '../ui/Popover'
import { aiCameraMove } from './aiCamera'
import { useDirector } from './store'
import { useTimeline } from './timelineState'
import '../styles/director3d.css'

export function AiCameraMove({ cameraId, disabled }: { cameraId: string; disabled: boolean }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const [open, setOpen] = useState(false)
  const [prompt, setPrompt] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    const { notify } = useDirector.getState()
    setBusy(true)
    try {
      await aiCameraMove(cameraId, prompt.trim(), t('d3t.mainCamera'))
      notify(t('d3m.ai.success'))
      useTimeline.getState().set({ open: true })
      setOpen(false)
    } catch (e) {
      notify(e instanceof Error && e.message === t('d3m.ai.sceneChanged') ? e.message : t('d3m.ai.failed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button ref={setAnchor} className="d3t-wide d3m-ai-btn" disabled={disabled} onClick={() => setOpen(!open)}>
        <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5">
          <path d="M10 2.5l1.8 4.7 4.7 1.8-4.7 1.8L10 15.5l-1.8-4.7L3.5 9l4.7-1.8zM15.5 13.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" />
        </svg>
        {t('d3m.ai.button')}
      </button>
      <Popover anchor={anchor} open={open} onClose={() => !busy && setOpen(false)} placement="bottom" className="d3-menu d3m-ai">
        <b>{t('d3m.ai.title')}</b>
        <p>{t('d3m.ai.desc')}</p>
        <label>{t('d3m.ai.prompt')}</label>
        <textarea value={prompt} placeholder={t('d3m.ai.placeholder')} rows={4} onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
        <ul>
          <li>{t('d3m.ai.reference')}</li>
          <li>{t('d3m.ai.preset')}</li>
        </ul>
        <button className="d3-primary" disabled={busy || !prompt.trim()} onClick={() => void run()}>
          {busy ? <><span className="cr-spinner cr-spinner-sm" />{t('d3m.ai.generating')}</> : t('d3m.ai.generate')}
        </button>
      </Popover>
    </>
  )
}
