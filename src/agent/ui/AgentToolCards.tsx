import { useBot, type BotBlock } from '../bot'
import { focusOn } from '../../canvas/focus'
import { openProject, openProjectTab } from '../../canvas/projects'
import { t } from '../../platform/i18n'
import { currentOutput, useReel } from '../../canvas/store'
import { useEdit } from '../../timeline/editStore'
import { IconLocate, IconVideo } from '../../ui/icons'
import { IconCanvas } from './directorIcons'
import '../../styles/agent-cards.css'

const parse = (b?: BotBlock): Record<string, any> | null => {
  try { return JSON.parse(b?.text ?? '') } catch { return null }
}

export function CutCard({ result }: { result?: BotBlock }) {
  const out = result?.status === 'error' ? null : parse(result)
  const node = useReel((s) => s.nodes.find((n) => n.id === out?.id))
  if (!result) return <div className="cr-pask-row is-live">{t('agent.cut.running')}</div>
  if (!out?.id) return null
  const src = node && currentOutput(node)
  const missing: string[] = out.missing ?? []
  return (
    <div className="cr-cut">
      {src ? <video src={src} controls preload="metadata" /> : <div className="cr-cut-empty"><IconVideo size={22} /><small>{t('agent.cut.notExported')}</small></div>}
      <div className="cr-cut-info">
        <b>{node?.data.name ?? t('agent.cut.title')}</b>
        <small>{t('agent.cut.summary', out.clips ?? 0, out.duration ?? 0)}{out.voiceovers ? ` · ${t('agent.cut.voices', out.voiceovers)}` : ''}{out.music ? ` · ${t('agent.cut.music')}` : ''}</small>
        {missing.length > 0 && <small className="is-warn">{t('agent.cut.missing', missing.join(', '))}</small>}
      </div>
      {node && (
        <footer>
          <button onClick={() => focusOn([node.id])}><IconLocate />{t('agent.cut.locate')}</button>
          <button className="is-primary" onClick={() => { focusOn([node.id]); useEdit.getState().open(node.id) }}>{t('agent.cut.open')}</button>
        </footer>
      )}
    </div>
  )
}

export function CanvasCard({ result }: { result?: BotBlock }) {
  const out = result?.status === 'error' ? null : parse(result)
  const here = useReel((s) => s.id)
  const busy = useBot((s) => !!s.chats.find((c) => c.id === s.chatId)?.busy)
  if (!out?.id) return null
  return (
    <div className="cr-canvas-card">
      <IconCanvas size={18} />
      <div><small>{t('agent.canvas.offer')}</small><b>{out.name || out.id}</b></div>
      {out.id === here ? <small>{t('agent.canvas.here')}</small> : (
        <span className="cr-offer-acts">
          <button onClick={() => openProjectTab(out.id)}>{t('agent.canvas.newTab')}</button>
          <button className="is-primary" disabled={busy} title={busy ? t('agent.canvas.wait') : undefined} onClick={() => openProject(out.id)}>{t('agent.canvas.open')}</button>
        </span>
      )}
    </div>
  )
}
