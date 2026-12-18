import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { t } from '../platform/i18n'
import { compile } from './agent/compile'
import { validate } from './agent/validate'
import { MotionTab, openTab } from './MotionTab'
import { MAIN_CAMERA_ID, newComposition, type Composition } from './model'
import { Properties } from './panels/Properties'
import { attachPath } from './pathBind'
import { useDirector } from './store'
import { useTimeline } from './timelineState'

const scene = (): Composition => {
  const commands = [{ op: 'add_prop', ref: 'a', asset: 'cube', at: { x: 0, z: 0.5 } }, { op: 'add_prop', ref: 'b', asset: 'cube', at: { x: 0.5, z: 0.5 } }]
  return compile(validate({ commands }), newComposition('Main'), {}).composition
}

describe('the motion tab', () => {
  it('picks the path for editing on the way in and lets go of it on the way out', () => {
    const base = scene()
    const c = attachPath(base, base.props[0].id, 'line', undefined, 'Camera', 'Line')
    const [a, b] = [c.props[0].id, c.props[1].id]
    useDirector.getState().open('n1', c)
    useDirector.getState().select([a])
    openTab(a, 'motion')
    expect(useTimeline.getState().picked).toEqual({ kind: 'path', pathId: c.animation.motionPaths[0].id, editing: true })
    expect([useDirector.getState().tab, useDirector.getState().selected]).toEqual(['motion', [a]])
    openTab(a, 'attrs')
    expect([useDirector.getState().tab, useTimeline.getState().picked]).toEqual(['attrs', null])
    useDirector.getState().select([b])
    useTimeline.getState().set({ picked: { kind: 'key', trackId: 'k', prop: null, time: 0 } })
    openTab(b, 'motion')
    expect([useDirector.getState().tab, useTimeline.getState().picked?.kind]).toEqual(['motion', 'key'])
  })

  it('writes a preset move to the main camera track with another camera selected', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const c = compile(validate({ commands: [{ op: 'add_camera', ref: 'side', shot_size: 'full', side: 'left' }] }), newComposition('Main'), {}).composition
    const side = c.cameras[1].id
    useDirector.getState().open('n1', c)
    useDirector.getState().select([side])
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => root.render(<MotionTab targetId={side} />))
    await act(async () => (host.querySelector('.d3t-wide') as HTMLButtonElement).click())
    await act(async () => ([...document.querySelectorAll('.d3t-move-menu .cr-menu-item')].find((b) => b.textContent === t('d3t.move.orbit')) as HTMLButtonElement).click())
    const tracks = useDirector.getState().composition!.animation.cameraTracks
    expect(tracks.map((k) => [k.targetId, k.keyframes.length])).toEqual([[MAIN_CAMERA_ID, 5]])
    await act(async () => root.unmount())
    host.remove()
  })

  it('is only offered for a single selection', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const c = scene()
    useDirector.getState().open('n1', c)
    const host = document.createElement('div')
    const root = createRoot(host)
    const tabs = () => [...host.querySelectorAll('.d3-tabs button')].map((x) => x.textContent)
    await act(async () => useDirector.getState().select([c.props[0].id]))
    await act(async () => root.render(<Properties />))
    expect(tabs()).toContain(t('d3t.tabMotion'))
    await act(async () => useDirector.getState().select(c.props.map((p) => p.id)))
    expect(tabs()).not.toContain(t('d3t.tabMotion'))
    await act(async () => root.unmount())
  })
})
