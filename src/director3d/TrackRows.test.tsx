import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { t } from '../platform/i18n'
import { compile } from './agent/compile'
import { validate } from './agent/validate'
import { newComposition, type CharacterTrack } from './model'
import { useDirector } from './store'
import { useTimeline } from './timelineState'
import { replaceTrack, setKey, trackFor } from './trackEdit'
import { TrackRows } from './TrackRows'

async function render() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const base = compile(validate({ commands: [{ op: 'add_character', ref: 'hero', at: { x: 0, z: 0 } }] }), newComposition('Main'), {}).composition
  const id = base.characters[0].id
  let c = base
  for (const time of [0, 2, 2.2]) c = setKey(c, id, ['position'], time, 'Camera', { position: { x: time, y: 0, z: 0 } })
  useDirector.getState().open('n1', c)
  useTimeline.getState().set({ time: 0, expanded: [trackFor(c.animation, id)!.track.id] })
  const host = document.createElement('div')
  const root = createRoot(host)
  const draw = () => {
    const now = useDirector.getState().composition!
    root.render(<TrackRows composition={now} pps={100} selected={[]} commit={useDirector.getState().commit} select={useDirector.getState().select} seek={() => {}} />)
  }
  await act(async () => draw())
  return { host, root, id, draw }
}

describe('TrackRows', () => {
  it('offers a curve button on each key segment wide enough, which selects the object and opens or closes that segment in the right panel', async () => {
    const { host, root, id, draw } = await render()
    useTimeline.getState().set({ curve: null })
    const buttons = host.querySelectorAll('.d3t-seg .d3t-seg-curve')
    expect(buttons).toHaveLength(1)
    await act(async () => (buttons[0] as HTMLButtonElement).click())
    const trackId = trackFor(useDirector.getState().composition!.animation, id)!.track.id
    expect(useDirector.getState().selected).toEqual([id])
    expect(useTimeline.getState().curve).toEqual({ trackId, prop: 'position', span: [0, 2] })
    await act(async () => draw())
    expect(host.querySelector('.d3t-seg.is-open')).not.toBeNull()
    await act(async () => (host.querySelector('.d3t-seg-curve') as HTMLButtonElement).click())
    expect(useTimeline.getState().curve).toBeNull()
    act(() => root.unmount())
  })

  it('selects the track on a click in its lane and leaves the playhead alone', async () => {
    const { host, root, id } = await render()
    useDirector.getState().select([])
    useTimeline.getState().set({ time: 1 })
    for (const lane of host.querySelector('.d3t-group')!.querySelectorAll('.d3t-lane')) {
      await act(async () => lane.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 350 })))
      expect(useDirector.getState().selected).toEqual([id])
    }
    expect(useTimeline.getState().time).toBe(1)
    act(() => root.unmount())
  })

  it('expands the track of a newly selected object and offers no expander on a track without keys', async () => {
    const { host, root, id, draw } = await render()
    useTimeline.getState().set({ expanded: [] })
    await act(async () => draw())
    expect(host.querySelectorAll('.d3t-prop')).toHaveLength(0)
    expect(host.querySelectorAll('button.d3t-chev')).toHaveLength(1)
    useDirector.getState().select([id])
    root.render(<TrackRows composition={useDirector.getState().composition!} pps={100} selected={[id]}
      commit={useDirector.getState().commit} select={useDirector.getState().select} seek={() => {}} />)
    await act(async () => {})
    expect(useTimeline.getState().expanded).toEqual([trackFor(useDirector.getState().composition!.animation, id)!.track.id])
    act(() => root.unmount())
  })

  it('offers only Delete on a property row, as the original, and no menu on a character track', async () => {
    const { host, root, id, draw } = await render()
    await act(async () => host.querySelector('.d3t-track .d3t-label')!.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })))
    expect(host.querySelector('.d3t-menu')).toBeNull()
    const label = host.querySelector('.d3t-prop .d3t-label')!
    await act(async () => label.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 })))
    const items = [...host.querySelectorAll('.d3t-menu button')]
    expect(items.map((b) => b.textContent)).toEqual([t('d3t.deleteProperty')])
    await act(async () => (items[0] as HTMLButtonElement).click())
    await act(async () => draw())
    const tr = trackFor(useDirector.getState().composition!.animation, id)!.track as CharacterTrack
    expect(tr.transformKeyframes).toEqual([])
    act(() => root.unmount())
  })

  it('closes the property menu on Esc without letting the key reach the editor', async () => {
    const { host, root } = await render()
    let reached = false
    await act(async () => root.render(
      <div onKeyDown={() => { reached = true }}>
        <TrackRows composition={useDirector.getState().composition!} pps={100} selected={[]} commit={useDirector.getState().commit} select={() => {}} seek={() => {}} />
      </div>,
    ))
    const label = host.querySelector('.d3t-prop .d3t-label')!
    await act(async () => label.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 10, clientY: 10 })))
    const mask = host.querySelector('.d3t-menu-mask')!
    await act(async () => { mask.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })) })
    expect([host.querySelector('.d3t-menu'), reached]).toEqual([null, false])
    act(() => root.unmount())
  })

  it('draws each motion clip as a bar across its span on the character row, with nothing to grab', async () => {
    const { host, root, id, draw } = await render()
    const c = useDirector.getState().composition!
    const tr = trackFor(c.animation, id)!.track as CharacterTrack
    useDirector.getState().commit(replaceTrack(c, 'character', { ...tr, motionClips: [{ id: 'w', motion: 'walk', start: 0.5, end: 1.75 }, { id: 'z', motion: 'wave', start: 2, end: 2.002 }] }))
    await act(async () => draw())
    const spans = [...host.querySelectorAll<HTMLElement>('.d3t-track .d3t-span')]
    expect(spans.map((s) => [s.style.left, s.style.width])).toEqual([['50px', '125px']])
    expect(host.querySelectorAll('.d3t-prop .d3t-span')).toHaveLength(0)
    act(() => root.unmount())
  })
})
