import { ReactFlowProvider } from '@xyflow/react'
import { lazy, Suspense, useEffect, useState } from 'react'

import { desktop } from './settings/api'

import { t } from './platform/i18n'
import { startJobs } from './generation/jobs'
import { LONG_JOBS } from './generation/longVideo'
import { loadMaterials } from './generation/materials'
import { loadToolPrompts } from './generation/toolPrompts'
import { loadGenDefaults } from './generation/defaults'
import { loadModels } from './generation/models'
import { loadInstances } from './platform/gateway/instances'
import { loadProject, nextCanvasName } from './canvas/projects'
import { useReel, type Project } from './canvas/store'
import { flush, startSync } from './canvas/sync'
import { Canvas } from './canvas/ui/Canvas'
import { Home } from './home/Home'
import { BotSettingsDialog } from './agent/ui/AgentSettings'
import { ErrorBoundary } from './ui/ErrorBoundary'
import { StaleNotice } from './ui/StaleNotice'
import { SettingsCenter } from './settings/SettingsCenter'
import { SkillBrowser } from './skills/ui/SkillBrowser'
import { watchStaleBuild } from './ui/stale'
import { toast } from './ui/Toast'
import './styles/common.css'

const PhonePage = lazy(() => import('./director3d/vcam/PhonePage').then((m) => ({ default: m.PhonePage })))

const saved = (ok: boolean) => (ok ? toast(t('sync.saved')) : toast(t('sync.saveFailed'), true, { label: t('sync.retryNow'), run: () => void flush() }))

/** The desktop shell asks before it closes the window: save first, then say it may go. */
function CloseHandshake() {
  useEffect(() => {
    const bridge = desktop()
    if (!bridge?.onBeforeClose) return
    return bridge.onBeforeClose(() => { void flush().finally(() => bridge.closeReady?.()) })
  }, [])
  return null
}

function Editor({ id }: { id: string }) {
  const [loaded, setLoaded] = useState<{ project: Project | null } | null>(null)
  const [failed, setFailed] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    setFailed('')
    const prefs = [loadToolPrompts(), loadGenDefaults()].map((p) => p.catch(() => {}))
    // the canvas opens at once; the model check runs behind it and controls that need it say they are checking
    void loadInstances().catch(() => {}).then(loadModels).catch(() => {})
    const ready = Promise.all([loadMaterials(), ...prefs])
    ready.then(() => Promise.all([loadProject(id), nextCanvasName()])).then(([project, name]) => {
      useReel.getState().load(id, project ?? { name, nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } })
      setLoaded({ project })
    }, (e: unknown) => setFailed(e instanceof Error ? e.message : String(e)))
  }, [id, attempt])
  useEffect(() => {
    if (!loaded) return
    const stopSync = startSync(id, loaded.project, saved)
    const stopJobs = startJobs([LONG_JOBS])
    return () => { stopJobs(); stopSync() }
  }, [id, loaded])
  if (failed) return (
    <div className="cr-loading cr-load-failed" role="alert">
      <p>{t('load.failed')}</p>
      <small>{failed}</small>
      <button onClick={() => setAttempt((n) => n + 1)}>{t('load.retry')}</button>
    </div>
  )
  if (!loaded) return <div className="cr-loading" />
  return (
    <ReactFlowProvider>
      <Canvas />
    </ReactFlowProvider>
  )
}

function Page() {
  const params = new URLSearchParams(location.search)
  const id = params.get('project')
  if (params.has('vcam')) return <Suspense fallback={<div className="cr-loading" />}><PhonePage /></Suspense>
  return id ? <Editor id={id} /> : <Home />
}

watchStaleBuild()

export const App = () => <ErrorBoundary><CloseHandshake /><Page /><BotSettingsDialog /><SettingsCenter /><SkillBrowser /><StaleNotice /></ErrorBoundary>
