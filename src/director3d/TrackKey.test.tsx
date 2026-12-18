import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { compile } from './agent/compile'
import { validate } from './agent/validate'
import { newComposition, type CharacterTrack, type Composition } from './model'
import { deletePicked } from './picked'
import { useDirector } from './store'
import { useTimeline } from './timelineState'
import { setKey, trackFor } from './trackEdit'
import { TrackKey } from './TrackKey'

const keyed = () => {
  const c = compile(validate({ commands: [{ op: 'add_character', ref: 'hero', at: { x: 0, z: 0 } }] }), newComposition('Main'), {}).composition
  const id = c.characters[0].id
  const at = (x: Composition, time: number) => setKey(x, id, [], time, 'Camera', { position: { x: time, y: 0, z: 0 }, rotation: { x: 0, y: time, z: 0 } })
  return setKey(at(at(c, 0), 2), id, ['pose'], 2, 'Camera')
}

const track = () => {
  const c = useDirector.getState().composition!
  return trackFor(c.animation, c.characters[0].id)!
}

const pointer = (el: Element, type: string, clientX: number) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, pointerId: 1 }))

async function render(prop: 'position' | null, duration = 10) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const c = keyed()
  useDirector.getState().open('n1', { ...c, animation: { ...c.animation, duration } })
  useTimeline.getState().set({ picked: null, time: 0 })
  const host = document.createElement('div')
  const root = createRoot(host)
  const draw = () => root.render(
    <div className="d3t-lane">
      <TrackKey composition={useDirector.getState().composition!} track={track()} prop={prop} time={2} pps={100}
        commit={useDirector.getState().commit} select={useDirector.getState().select} seek={(time) => useTimeline.getState().set({ time })} />
    </div>,
  )
  await act(async () => draw())
  const el = host.querySelector('.d3t-key')!
  Object.assign(el.parentElement!, { setPointerCapture: () => {} })
  return { el, root }
}

describe('picking keyframes on the timeline', () => {
  it('picks a key on click, keeps it on a small wobble, and Delete removes only that property', async () => {
    const { el, root } = await render('position')
    useDirector.getState().select([])
    await act(async () => {
      pointer(el, 'pointerdown', 200)
      pointer(el, 'pointermove', 203)
      pointer(el, 'pointerup', 203)
    })
    expect(useTimeline.getState().picked).toEqual({ kind: 'key', trackId: track().track.id, prop: 'position', time: 2 })
    expect(useDirector.getState().selected).toEqual([track().track.targetId])
    expect(useTimeline.getState().time).toBe(2)
    expect((track().track as CharacterTrack).transformKeyframes.map((k) => k.time)).toEqual([0, 2])
    expect(el.classList.contains('is-picked')).toBe(true)
    expect(deletePicked()).toBe(true)
    const keys = (track().track as CharacterTrack).transformKeyframes
    expect(keys.map((k) => [k.time, k.position?.x, k.rotation?.y])).toEqual([[0, 0, 0], [2, undefined, 2]])
    expect(useTimeline.getState().picked).toBeNull()
    act(() => root.unmount())
  })

  it('moves only the dragged property live, in one undo step, and keeps it picked at its new time', async () => {
    const { el, root } = await render('position')
    const before = useDirector.getState().composition
    await act(async () => {
      pointer(el, 'pointerdown', 200)
      pointer(el, 'pointermove', 230)
    })
    expect((track().track as CharacterTrack).transformKeyframes.map((k) => k.time)).toEqual([0, 2, 2.3])
    expect(useTimeline.getState().time).toBe(2.3)
    await act(async () => {
      pointer(el, 'pointermove', 250)
      pointer(el, 'pointerup', 250)
    })
    const keys = (track().track as CharacterTrack).transformKeyframes
    expect(keys.map((k) => [k.time, k.position?.x, k.rotation?.y])).toEqual([[0, 0, 0], [2, undefined, 2], [2.5, 2, undefined]])
    expect((track().track as CharacterTrack).poseKeyframes.map((k) => k.time)).toEqual([2])
    expect(useTimeline.getState().picked).toMatchObject({ prop: 'position', time: 2.5 })
    expect(useDirector.getState().dragging).toBe(false)
    useDirector.getState().undo()
    expect(useDirector.getState().composition).toBe(before)
    act(() => root.unmount())
  })

  it('moves every property at that time from the collapsed row and merges into a key it lands on', async () => {
    const { el, root } = await render(null)
    await act(async () => {
      pointer(el, 'pointerdown', 200)
      pointer(el, 'pointermove', 0)
      pointer(el, 'pointerup', 0)
    })
    const tr = track().track as CharacterTrack
    expect(tr.transformKeyframes.map((k) => [k.time, k.position?.x, k.rotation?.y])).toEqual([[0, 2, 2]])
    expect(tr.poseKeyframes.map((k) => k.time)).toEqual([0])
    act(() => root.unmount())
  })

  it('draws a key past a shortened duration at the right edge', async () => {
    const { el, root } = await render('position', 1.5)
    expect((el as HTMLElement).style.left).toBe('150px')
    act(() => root.unmount())
  })

  it('deletes every property at that time when picked on the collapsed row', async () => {
    const { el, root } = await render(null)
    await act(async () => {
      pointer(el, 'pointerdown', 200)
      pointer(el, 'pointerup', 200)
    })
    expect(deletePicked()).toBe(true)
    const tr = track().track as CharacterTrack
    expect([tr.transformKeyframes.map((k) => k.time), tr.poseKeyframes]).toEqual([[0], []])
    act(() => root.unmount())
  })
})
