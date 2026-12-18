import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { compile } from './agent/compile'
import { validate } from './agent/validate'
import { newComposition, type CharacterTrack, type Composition } from './model'
import { useDirector } from './store'
import { setKey, setSpeedCurve, trackFor } from './trackEdit'
import { keySpan, rescaleTrack, TrackRange } from './TrackRange'

const scene = () => {
  const c = compile(validate({ commands: [{ op: 'add_character', ref: 'hero', at: { x: 0, z: 0 } }] }), newComposition('Main'), {}).composition
  const id = c.characters[0].id
  let next = setKey(setKey(c, id, ['position'], 2, 'Camera'), id, ['position'], 4, 'Camera', { position: { x: 4, y: 0, z: 0 } })
  next = setKey(next, id, ['pose'], 3, 'Camera')
  return setSpeedCurve(next, trackFor(next.animation, id)!, 'position', [2, 4], { preset: 'easeIn', x1: 0.42, y1: 0, x2: 1, y2: 1 })
}
const track = (c: Composition) => trackFor(c.animation, c.characters[0].id)!

describe('rescaleTrack', () => {
  it('spans the keys and maps keys, pose keys and segment curves into the new range', () => {
    const c = scene()
    expect(keySpan(track(c))).toEqual([2, 4])
    const next = rescaleTrack(c, track(c), [2, 4], [1, 5])
    const tr = track(next).track as CharacterTrack
    expect(tr.transformKeyframes.map((k) => k.time)).toEqual([1, 5])
    expect(tr.poseKeyframes.map((k) => k.time)).toEqual([3])
    expect(tr.speedCurveSegments?.map((s) => [s.start, s.end])).toEqual([[1, 5]])
  })
})

describe('TrackRange', () => {
  it('stretches the track from its end handle in one undo step', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const c = scene()
    useDirector.getState().open('n1', c)
    const host = document.createElement('div')
    const root = createRoot(host)
    const draw = () => root.render(<TrackRange composition={useDirector.getState().composition!} track={track(useDirector.getState().composition!)} pps={100} commit={useDirector.getState().commit} />)
    await act(async () => draw())
    const end = host.querySelectorAll('.d3t-bar-edge')[1]
    Object.assign(end, { setPointerCapture: () => {} })
    const pointer = (type: string, clientX: number) => end.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, pointerId: 1 }))
    await act(async () => {
      pointer('pointerdown', 400)
      pointer('pointermove', 500)
      pointer('pointermove', 600)
      pointer('pointerup', 600)
    })
    expect((track(useDirector.getState().composition!).track as CharacterTrack).transformKeyframes.map((k) => k.time)).toEqual([2, 6])
    expect(useDirector.getState().dragging).toBe(false)
    useDirector.getState().undo()
    expect(useDirector.getState().composition).toBe(c)
    act(() => root.unmount())
  })
})
