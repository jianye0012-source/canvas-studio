import { t } from '../platform/i18n'
import type { Composition, TrackProperty } from './model'
import { sameTime } from './timeline'
import { IconDiamond } from './timelineIcons'
import { useTimeline, type Picked } from './timelineState'
import { deleteKey, moveKey, type TrackRef } from './trackEdit'

const DRAG_PX = 6

const isPicked = (picked: Picked | null, trackId: string, prop: TrackProperty | null, time: number) =>
  picked?.kind === 'key' && picked.trackId === trackId && picked.prop === prop && sameTime(picked.time, time)

interface Props {
  composition: Composition
  track: TrackRef
  prop: TrackProperty | null
  time: number
  pps: number
  commit: (next: Composition, transient?: boolean) => void
  select: (ids: string[]) => void
  seek: (time: number) => void
}

export function TrackKey({ composition: c, track: ref, prop, time, pps, commit, select, seek }: Props) {
  const picked = useTimeline((s) => isPicked(s.picked, ref.track.id, prop, time))
  const pick = (at: number) => useTimeline.getState().set({ picked: { kind: 'key', trackId: ref.track.id, prop, time: at } })

  const down = (e: React.PointerEvent) => {
    e.stopPropagation()
    select([ref.track.targetId])
    pick(time)
    seek(time)
    const lane = e.currentTarget.parentElement!
    e.currentTarget.setPointerCapture(e.pointerId)
    const x0 = e.clientX
    let to = time
    let moved = false
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientX - x0) < DRAG_PX) return
      const at = Math.min(c.animation.duration, Math.max(0, Math.round((time + (ev.clientX - x0) / pps) * 100) / 100))
      if (at === to) return
      to = at
      if (!moved) lane.setPointerCapture(ev.pointerId)
      moved = true
      commit(to === time ? c : moveKey(c, ref, time, to, prop ?? undefined), true)
      pick(to)
      seek(to)
    }
    const up = () => {
      lane.removeEventListener('pointermove', move)
      lane.removeEventListener('pointerup', up)
      if (moved) commit(to === time ? { ...c } : moveKey(c, ref, time, to, prop ?? undefined))
    }
    lane.addEventListener('pointermove', move)
    lane.addEventListener('pointerup', up)
  }

  const remove = (e: React.MouseEvent) => {
    e.stopPropagation()
    commit(deleteKey(c, ref, prop!, time))
    useTimeline.getState().set({ picked: null })
  }

  return (
    <span className={`d3t-key${prop ? '' : ' is-summary'}${picked ? ' is-picked' : ''}`} style={{ left: Math.min(time, c.animation.duration) * pps }}
      title={prop ? t('d3t.keyTip', time.toFixed(2)) : undefined}
      onPointerDown={down} onDoubleClick={prop ? remove : undefined}>
      <IconDiamond size={prop ? 12 : 10} filled />
    </span>
  )
}
