import { useEffect } from 'react'

import { lookThroughTimeline, Playback } from './playback'
import { useDirector } from './store'
import { useTimeline } from './timelineState'

export function togglePlay() {
  const s = useTimeline.getState()
  s.set({ playing: !s.playing })
}

export function Player() {
  const engine = useDirector((s) => s.engine)
  const c = useDirector((s) => s.composition)
  const { time, playing, open, exporting, set } = useTimeline()
  const duration = c?.animation.duration ?? 0
  const busy = playing || exporting !== null

  useEffect(() => {
    if (useTimeline.getState().time > duration) set({ time: duration })
  }, [duration])

  useEffect(() => {
    if (engine && c && (open || playing)) Playback.of(engine).seek(time)
  }, [engine, c, time, open, playing])

  useEffect(() => {
    if (!playing || !duration) return
    let last = performance.now()
    let id = 0
    const tick = (now: number) => {
      const { time: at, loop } = useTimeline.getState()
      let next = at + (now - last) / 1000
      last = now
      if (next >= duration) {
        if (!loop) return set({ time: duration, playing: false })
        next %= duration
      }
      set({ time: next })
      id = requestAnimationFrame(tick)
    }
    id = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(id)
  }, [playing, duration])

  useEffect(() => (playing ? lookThroughTimeline() : undefined), [playing])

  useEffect(() => {
    engine?.gizmo.setEnabled(!busy)
  }, [engine, busy])

  return null
}
