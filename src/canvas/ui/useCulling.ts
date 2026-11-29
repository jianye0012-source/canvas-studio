import { useStoreApi, type ReactFlowState } from '@xyflow/react'
import { useEffect } from 'react'

import { cullEdges, cullNodes, flips, viewBox, type Box, type CullItem } from '../cull'

const ATTR = 'data-culled'

function boxes(state: ReactFlowState) {
  const items: CullItem[] = []
  const map = new Map<string, Box>()
  for (const n of state.nodeLookup.values()) {
    const { width, height } = n.measured
    const box = width && height ? { x: n.internals.positionAbsolute.x, y: n.internals.positionAbsolute.y, w: width, h: height } : null
    if (box) map.set(n.id, box)
    items.push({ id: n.id, box, keep: !!(n.selected || n.dragging || n.hidden) })
  }
  return { items, map }
}

function apply(root: HTMLElement, selector: string, ids: string[], on: boolean, edges: boolean) {
  if (!ids.length) return
  const want = new Set(ids)
  for (const el of root.querySelectorAll<HTMLElement>(selector)) {
    const id = el.dataset.id
    if (!id || !want.has(id)) continue
    const target = edges ? el.parentElement ?? el : el
    target.toggleAttribute(ATTR, on)
  }
}

export function useCulling() {
  const store = useStoreApi()
  useEffect(() => {
    let frame = 0
    let nodesHidden = new Set<string>()
    let edgesHidden = new Set<string>()
    let resync = false
    const run = () => {
      frame = 0
      const state = store.getState()
      const root = state.domNode
      if (!root || !state.width || !state.height) return
      const view = viewBox(state.transform, state.width, state.height)
      const { items, map } = boxes(state)
      const nextNodes = cullNodes(items, view)
      const nextEdges = cullEdges(state.edges, map, view)
      const n = flips(nodesHidden, nextNodes)
      const e = flips(resync ? new Set<string>() : edgesHidden, nextEdges)
      resync = false
      apply(root, '.react-flow__node', n.hide, true, false)
      apply(root, '.react-flow__node', n.show, false, false)
      apply(root, '.react-flow__edge', e.hide, true, true)
      apply(root, '.react-flow__edge', e.show, false, true)
      nodesHidden = nextNodes
      edgesHidden = nextEdges
    }
    const schedule = () => { if (!frame) frame = requestAnimationFrame(run) }
    const stop = store.subscribe((s, prev) => {
      if (s.edges !== prev.edges) resync = true
      if (s.transform !== prev.transform || s.nodes !== prev.nodes || s.edges !== prev.edges || s.width !== prev.width || s.height !== prev.height) schedule()
    })
    schedule()
    return () => {
      stop()
      cancelAnimationFrame(frame)
      store.getState().domNode?.querySelectorAll(`[${ATTR}]`).forEach((el) => el.removeAttribute(ATTR))
    }
  }, [store])
}
