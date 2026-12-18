import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { compile } from '../agent/compile'
import { validate } from '../agent/validate'
import { mainCamera, newComposition, type PropTrack } from '../model'
import { useDirector } from '../store'
import { useTimeline } from '../timelineState'
import { setKey, trackFor } from '../trackEdit'
import { Vec3Field } from './fields'
import { KeyButton } from './KeyButton'

describe('keyframe button in the properties panel', () => {
  it('adds and removes a key of one property at the playhead and shows when it is keyed', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const base = compile(validate({ commands: [{ op: 'add_prop', ref: 'box', asset: 'cube', at: { x: 0, z: 0 } }] }), newComposition('Main'), {}).composition
    const id = base.props[0].id
    useDirector.getState().open('n1', setKey(setKey(base, id, [], 0, 'Camera', { position: { x: 0, y: 0, z: 0 } }), id, [], 2, 'Camera', { position: { x: 2, y: 0, z: 0 } }))
    useTimeline.getState().set({ open: false, time: 1, picked: null })
    const host = document.createElement('div')
    const root = createRoot(host)
    await act(async () => root.render(<KeyButton id={id} prop="position" />))
    expect(host.querySelector('button')).toBeNull()
    await act(async () => useTimeline.getState().set({ open: true }))
    const button = () => host.querySelector('button')!
    expect(button().classList.contains('is-on')).toBe(false)
    const keys = () => (trackFor(useDirector.getState().composition!.animation, id)!.track as PropTrack).keyframes
    await act(async () => button().click())
    expect(keys().map((k) => [k.time, k.position?.x])).toEqual([[0, 0], [1, 1], [2, 2]])
    expect(useTimeline.getState().picked).toMatchObject({ kind: 'key', prop: 'position', time: 1 })
    expect(button().classList.contains('is-on')).toBe(true)
    await act(async () => button().click())
    expect(keys().map((k) => k.time)).toEqual([0, 2])
    expect(useTimeline.getState().picked).toBeNull()
    act(() => root.unmount())
  })

  it('offers the main camera its keys before it has a track, but not an object without one', async () => {
    const base = compile(validate({ commands: [{ op: 'add_prop', ref: 'box', asset: 'cube', at: { x: 0, z: 0 } }] }), newComposition('Main'), {}).composition
    useDirector.getState().open('n1', base)
    useTimeline.getState().set({ open: true, time: 0, picked: null })
    const cam = mainCamera(base)!.id
    const host = document.createElement('div')
    const root = createRoot(host)
    await act(async () => root.render(<><KeyButton id={base.props[0].id} prop="position" /><KeyButton id={cam} prop="fov" /></>))
    expect(host.querySelectorAll('button')).toHaveLength(1)
    await act(async () => host.querySelector('button')!.click())
    const track = trackFor(useDirector.getState().composition!.animation, cam)!.track
    expect(useTimeline.getState().picked).toMatchObject({ kind: 'key', trackId: track.id, prop: 'fov', time: 0 })
    expect(host.querySelector('button')!.getAttribute('aria-pressed')).toBe('true')
    act(() => root.unmount())
  })

  it('puts the key button into each of the three boxes of a vector', async () => {
    const host = document.createElement('div')
    const root = createRoot(host)
    await act(async () => root.render(<Vec3Field label="p" value={{ x: 0, y: 0, z: 0 }} onChange={() => {}} keyButton={<button className="k" />} />))
    expect(host.querySelectorAll('.d3-num .k')).toHaveLength(3)
    act(() => root.unmount())
  })
})
