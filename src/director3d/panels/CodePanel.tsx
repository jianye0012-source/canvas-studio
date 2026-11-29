import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { socketState } from '../../platform/gateway/ws'
import { commit } from '../edit'
import { closePlugin, isTrusted, setTrusted, syncPlugin, usePlugin, type PluginStatus } from '../plugin'
import { scene, useDirector } from '../store'
import '../../styles/director3d.css'

const STATUS: Record<PluginStatus, string> = {
  empty: 'd3c.status.empty',
  storedUntrusted: 'd3c.status.storedUntrusted',
  running: 'd3c.status.running',
  error: 'd3c.status.error',
  disabled: 'd3c.status.disabled',
}
const MCP_POLL_MS = 2000
const DEBUG_MS = 6000

export function usePluginRuntime() {
  const engine = useDirector((s) => s.engine)
  const plugin = useDirector((s) => s.composition?.plugin)
  useEffect(() => syncPlugin(engine, useDirector.getState().composition), [engine, plugin])
  useEffect(() => closePlugin, [])
}

function useMcp() {
  const agentAt = usePlugin((s) => s.agentAt)
  const [state, setState] = useState(socketState())
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => {
      setState(socketState())
      setNow(Date.now())
    }, MCP_POLL_MS)
    return () => clearInterval(timer)
  }, [])
  if (Math.max(now, agentAt) - agentAt < DEBUG_MS) return 'debugging'
  return state === WebSocket.OPEN ? 'connected' : state === WebSocket.CONNECTING ? 'connecting' : 'disconnected'
}

function TrustDialog({ onClose }: { onClose: () => void }) {
  const run = () => {
    const { engine, composition, notify } = useDirector.getState()
    if (!setTrusted(true)) return notify(t('d3c.trustStorageFailed'))
    if (!engine) notify(t('d3c.viewportNotReady'))
    syncPlugin(engine, composition, true)
    onClose()
  }
  return createPortal(
    <div className="d3-sheet-mask" onClick={onClose}>
      <div className="d3c-trust" role="dialog" onClick={(e) => e.stopPropagation()}>
        <b>{t('d3c.trustTitle')}</b>
        <p>{t('d3c.trustDescription')}</p>
        <div className="d3c-trust-actions">
          <button onClick={onClose}>{t('d3c.cancel')}</button>
          <button className="is-primary" onClick={run}>{t('d3c.trustRun')}</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function CodePanel() {
  const saved = useDirector((s) => s.composition?.plugin)
  const { status, error } = usePlugin()
  const mcp = useMcp()
  const [draft, setDraft] = useState(saved?.code ?? '')
  const [trust, setTrust] = useState(false)
  useEffect(() => setDraft(saved?.code ?? ''), [saved?.code])
  const dirty = draft !== (saved?.code ?? '')
  const save = () => {
    commit({ ...scene(), plugin: { code: draft, enabled: true } })
    if (draft.trim() && !isTrusted()) setTrust(true)
  }
  const reset = () => {
    const { engine, composition, notify } = useDirector.getState()
    if (!engine) return notify(t('d3c.viewportNotReady'))
    syncPlugin(engine, composition, true)
  }
  const revoke = () => {
    setTrusted(false)
    syncPlugin(useDirector.getState().engine, scene(), true)
  }
  return (
    <div className="d3c">
      <div className="d3c-chips">
        <span className={`d3c-chip is-${status}`}>{t(dirty ? 'd3c.unsaved' : STATUS[status])}</span>
        <span className={`d3c-chip is-mcp-${mcp}`}>{t(`d3c.mcp.${mcp}`)}</span>
      </div>
      {status === 'storedUntrusted' && (
        <div className="d3c-hint">
          {t('d3c.untrustedHint')}
          <button onClick={() => setTrust(true)}>{t('d3c.trustRun')}</button>
        </div>
      )}
      <textarea className="d3c-code" spellCheck={false} value={draft} placeholder={`const a = director.find('${t('d3.characterLabel', 'A')}')
director.onFrame((dt) => { a.rotation.y += dt })`} onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); save() } }} />
      {status === 'error' && error && <div className="d3c-error">{error}</div>}
      <button className="d3-primary" disabled={!draft.trim() && !saved?.code} onClick={save}>{t('d3c.saveRun')}</button>
      <div className="d3c-actions">
        <button disabled={!dirty} onClick={() => setDraft(saved?.code ?? '')}>{t('d3c.restore')}</button>
        <button disabled={status !== 'running' && status !== 'error'} onClick={reset}>{t('d3c.reset')}</button>
        <button disabled={!saved?.enabled} onClick={() => commit({ ...scene(), plugin: { code: saved!.code, enabled: false } })}>{t('d3c.disable')}</button>
        <button disabled={!isTrusted()} onClick={revoke}>{t('d3c.revoke')}</button>
      </div>
      {trust && <TrustDialog onClose={() => setTrust(false)} />}
    </div>
  )
}
