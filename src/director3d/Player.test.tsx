import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'

import type { DirectorEngine } from './engine'
import { newComposition } from './model'
import { Player, togglePlay } from './Player'
import { useDirector } from './store'
import { useTimeline } from './timelineState'

const seek = vi.fn<(time: number) => void>()
vi.mock('./playback', () => ({ Playback: { of: () => ({ seek }) }, lookThroughTimeline: () => () => {} }))

async function mount() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const setEnabled = vi.fn<(on: boolean) => void>()
  useDirector.getState().open('n1', newComposition('Main'))
  useDirector.setState({ engine: { gizmo: { setEnabled } } as unknown as DirectorEngine })
  useTimeline.getState().set({ time: 0, playing: false, open: false, exporting: null })
  const root = createRoot(document.createElement('div'))
  await act(async () => root.render(<Player />))
  return { root, setEnabled }
}

describe('Player', () => {
  it('stays at the end when played there without loop and wraps round with it', async () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb))
    const run = () => frames.splice(0).forEach((cb) => cb(performance.now() + 100))
    const { root } = await mount()
    const duration = useDirector.getState().composition!.animation.duration
    await act(async () => useTimeline.getState().set({ time: duration, loop: false }))
    await act(async () => togglePlay())
    expect(useTimeline.getState()).toMatchObject({ playing: true, time: duration })
    await act(async () => run())
    expect(useTimeline.getState()).toMatchObject({ playing: false, time: duration })
    await act(async () => useTimeline.getState().set({ loop: true }))
    await act(async () => togglePlay())
    await act(async () => run())
    expect(useTimeline.getState().playing).toBe(true)
    expect(useTimeline.getState().time).toBeLessThan(1)
    await act(async () => togglePlay())
    act(() => root.unmount())
    vi.restoreAllMocks()
  })

  it('keeps the playhead within a shortened duration', async () => {
    const { root } = await mount()
    await act(async () => useTimeline.getState().set({ time: 8 }))
    const c = useDirector.getState().composition!
    await act(async () => useDirector.getState().commit({ ...c, animation: { ...c.animation, duration: 5 } }))
    expect(useTimeline.getState().time).toBe(5)
    act(() => root.unmount())
  })

  it('disables the gizmo while playing or exporting and samples the scene while playing with the timeline closed', async () => {
    const frames: FrameRequestCallback[] = []
    vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => frames.push(cb))
    const run = () => frames.splice(0).forEach((cb) => cb(performance.now() + 100))
    const { root, setEnabled } = await mount()
    expect(setEnabled).toHaveBeenLastCalledWith(true)
    seek.mockClear()
    await act(async () => useTimeline.getState().set({ time: 1 }))
    await act(async () => run())
    expect(seek).not.toHaveBeenCalled()
    await act(async () => useTimeline.getState().set({ playing: true }))
    expect(setEnabled).toHaveBeenLastCalledWith(false)
    await act(async () => run())
    expect(seek).toHaveBeenCalled()
    expect(useTimeline.getState().time).toBeGreaterThan(1)
    await act(async () => useTimeline.getState().set({ playing: false, exporting: 0 }))
    expect(setEnabled).toHaveBeenLastCalledWith(false)
    await act(async () => useTimeline.getState().set({ exporting: null }))
    expect(setEnabled).toHaveBeenLastCalledWith(true)
    act(() => root.unmount())
    vi.restoreAllMocks()
  })
})
