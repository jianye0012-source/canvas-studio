import { Suspense, useEffect } from 'react'
import { TopToolbar } from './TopToolbar'

import { isScreenplay } from '../../script/screenplay'
import { currentOutput, type ReelNode } from '../store'
import { Shell } from '../../tools/ui/Bar'
import { useActiveTool, useTool } from '../../tools/mode'
import { Toolbar } from '../../tools/ui/Toolbar'
import { MODES } from '../../tools/ui/tools'
import { ScreenplayTools } from '../../script/ui/ScreenplayTools'
import { ScriptTools } from '../../script/ui/ScriptTools'

function MediaTools({ node, src }: { node: ReelNode; src: string }) {
  const tool = useActiveTool(node.id)
  const mode = tool ? MODES[tool] : undefined
  useEffect(() => {
    if (!tool) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') void (mode?.exit ? mode.exit(node, src) : useTool.getState().close()) }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [tool, mode, node, src])
  const { panel: Panel, bar: Bar, top: Top } = mode ?? {}
  return (
    <>
      {mode && 'top' in mode
        ? Top && <Suspense fallback={null}><Top node={node} src={src} /></Suspense>
        : (
          <Shell id={node.id} scaled={node.type !== 'image'} bottom={!!mode?.bottom}>
            {Bar ? <Suspense fallback={null}><Bar node={node} src={src} /></Suspense> : <Toolbar node={node} src={src} />}
          </Shell>
        )}
      {Panel && <Shell id={node.id} bottom plain><Suspense fallback={null}><Panel node={node} src={src} /></Suspense></Shell>}
    </>
  )
}

export function NodeTools({ node }: { node: ReelNode }) {
  useEffect(() => () => {
    if (useTool.getState().node === node.id) useTool.getState().close()
  }, [node.id])
  if (node.data.job) return null
  if (node.type === 'script') {
    if (!node.data.script && !isScreenplay(node)) return null
    return (
      <TopToolbar nodeId={node.id} offset={40} isVisible className="cr-nt nodrag nopan nowheel">
        {node.data.script ? <ScriptTools node={node} /> : <ScreenplayTools node={node} />}
      </TopToolbar>
    )
  }
  const src = currentOutput(node)
  if (!src || node.type === 'text') return null
  return <MediaTools node={node} src={src} />
}
