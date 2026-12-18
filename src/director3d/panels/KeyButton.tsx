import { useMemo } from 'react'

import { t } from '../../platform/i18n'
import { commit } from '../edit'
import { mainCamera, type Composition, type TrackProperty } from '../model'
import { useDirector } from '../store'
import { sameTime, sampleComposition } from '../timeline'
import { IconDiamond } from '../timelineIcons'
import { useTimeline } from '../timelineState'
import { deleteKey, keyTimes, setKey, trackFor } from '../trackEdit'

export function useShown(): Composition {
  const c = useDirector((s) => s.composition)!
  const open = useTimeline((s) => s.open)
  const time = useTimeline((s) => s.time)
  return useMemo(() => (open ? sampleComposition(c, time) : c), [c, open, time])
}

export function KeyButton({ id, prop }: { id: string; prop: TrackProperty }) {
  const c = useDirector((s) => s.composition)!
  const { open, time, set } = useTimeline()
  const ref = trackFor(c.animation, id)
  if (!open || (!ref && mainCamera(c)?.id !== id)) return null
  const at = ref && keyTimes(ref, prop).find((k) => sameTime(k, time))
  const toggle = (e: React.MouseEvent) => {
    e.preventDefault()
    if (ref && at !== undefined) {
      commit(deleteKey(c, ref, prop, at))
      return set({ picked: null })
    }
    const next = setKey(c, id, [prop], time, t('d3t.mainCamera'))
    commit(next)
    set({ picked: { kind: 'key', trackId: trackFor(next.animation, id)!.track.id, prop, time } })
  }
  const label = t(at !== undefined ? 'd3t.keyHere' : 'd3t.keyNone')
  return (
    <button type="button" className={`d3-key-btn${at !== undefined ? ' is-on' : ''}`} onClick={toggle} aria-pressed={at !== undefined} aria-label={label} title={label}>
      <IconDiamond size={12} filled={at !== undefined} />
    </button>
  )
}
