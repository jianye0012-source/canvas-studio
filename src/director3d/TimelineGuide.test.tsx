import { act } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { compile } from './agent/compile'
import { validate } from './agent/validate'
import type { DirectorEngine } from './engine'
import { followGuide, guideSeen, guideTarget } from './guideSteps'
import { newComposition } from './model'
import { useDirector } from './store'
import { TimelineDock } from './TimelineDock'
import { useTimeline } from './timelineState'
import { trackFor } from './trackEdit'

const scene = () => compile(validate({ commands: [
  { op: 'add_character', ref: 'hero', at: { x: 0, z: 0 } },
  { op: 'add_prop', ref: 'box', asset: 'cube', at: { x: 1, z: 0 } },
] }), newComposition('Main'), {}).composition

describe('guide steps', () => {
  it('builds the track for the selected person, prop or group, else the first person', () => {
    const c = scene()
    expect(guideTarget(c, [c.props[0].id])).toBe(c.props[0].id)
    expect(guideTarget(c, [c.cameras[0].id])).toBe(c.characters[0].id)
    expect(guideTarget({ ...c, characters: [] }, [])).toBe(c.props[0].id)
    expect(guideTarget({ ...c, characters: [], props: [] }, [])).toBeNull()
  })

  it('moves on as the user does each step by hand, and ends when the path menu closes without a path', () => {
    const f = { owned: false, menu: false, bound: false, playing: false }
    expect(followGuide(0, f)).toBeUndefined()
    expect(followGuide(0, { ...f, owned: true })).toBe(1)
    expect(followGuide(1, { ...f, menu: true })).toBe(2)
    expect(followGuide(2, { ...f, menu: true })).toBeUndefined()
    expect(followGuide(2, { ...f, bound: true })).toBe(3)
    expect(followGuide(2, f)).toBeNull()
    expect(followGuide(3, { ...f, playing: true })).toBe(4)
    expect(followGuide(4, { ...f, playing: true })).toBeUndefined()
  })
})

describe('TimelineGuide', () => {
  it('walks through the five steps with Next once, then stays away', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    localStorage.clear()
    const engine = { canvas: document.createElement('canvas'), root: new THREE.Group(), invalidate: () => {} } as unknown as DirectorEngine
    const c = scene()
    const hero = c.characters[0].id
    useDirector.getState().open('n1', c)
    useDirector.setState({ engine })
    useTimeline.getState().set({ time: 0, playing: false, guide: null, drawMenu: null })
    const host = document.createElement('div')
    document.body.append(host)
    const root = createRoot(host)
    await act(async () => root.render(<TimelineDock />))
    const bubble = () => document.querySelector('.d3g-bubble')
    const nextButton = () => document.querySelector<HTMLButtonElement>('.d3g-foot .is-primary')!
    expect(bubble()?.textContent).toContain('1/5')
    await act(async () => nextButton().click())
    expect(useDirector.getState().selected).toEqual([hero])
    expect(trackFor(useDirector.getState().composition!.animation, hero)).toBeDefined()
    expect(useTimeline.getState().guide).toBe(1)
    await act(async () => nextButton().click())
    expect(useTimeline.getState()).toMatchObject({ guide: 2, drawMenu: { targetId: hero } })
    expect(document.querySelector('[data-guide="ring"]')).not.toBeNull()
    await act(async () => nextButton().click())
    expect(useDirector.getState().composition!.animation.motionPaths).toHaveLength(1)
    expect(useTimeline.getState()).toMatchObject({ guide: 3, drawMenu: null })
    await act(async () => nextButton().click())
    expect(useTimeline.getState()).toMatchObject({ guide: 4, playing: true })
    await act(async () => useTimeline.getState().set({ playing: false }))
    await act(async () => document.querySelector<HTMLButtonElement>('.d3g-foot button')!.click())
    expect([useTimeline.getState().guide, guideSeen(), bubble()]).toEqual([null, true, null])
    await act(async () => root.unmount())
    const again = createRoot(host)
    await act(async () => again.render(<TimelineDock />))
    expect(useTimeline.getState().guide).toBeNull()
    await act(async () => again.unmount())
    host.remove()
    useDirector.setState({ engine: null })
  })
})
