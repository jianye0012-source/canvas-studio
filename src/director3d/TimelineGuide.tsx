import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../platform/i18n'
import '../styles/d3guide.css'
import { openDrawMenu, pathBound, pickTool } from './DrawMenu'
import { scene, useDirector } from './store'
import { endGuide, followGuide, guideSeen, guideTarget, ownsTrack } from './guideSteps'
import { useTimeline } from './timelineState'
import { newTrack, trackFor } from './trackEdit'

const STEPS = [
  { anchor: 'add-track', width: 260, dx: -80 },
  { anchor: 'draw', width: 300, dx: -64 },
  { anchor: 'ring', width: 360, dx: -48 },
  { anchor: 'play', width: 300, dx: 12 },
  { anchor: 'export', width: 360, dx: -268 },
]
const EDGE = 12
const RING = 60

type Spot = { left: number; top: number; width: number; x: number; y: number }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
const drawButton = (id: string | null) => (id ? document.querySelector<HTMLElement>(`.d3t-dock [data-draw-target="${id}"]`) : null)
const byGuide = (name: string) => document.querySelector<HTMLElement>(`[data-guide="${name}"]`)

function anchorOf(step: number, target: string | null): HTMLElement | null {
  const name = STEPS[step].anchor
  if (name === 'export') return byGuide(name)
  return (name === 'draw' ? drawButton(target) : byGuide(name)) ?? (name === 'ring' ? drawButton(target) : null) ?? byGuide('add-track')
}

function next(step: number) {
  const { selected, select, commit } = useDirector.getState()
  const { drawMenu, set } = useTimeline.getState()
  const c = scene()
  const id = guideTarget(c, selected)
  if (step === 0) {
    if (!id) return endGuide()
    select([id])
    const made = trackFor(c.animation, id) ? null : newTrack(c, id, t('d3t.mainCamera'))
    if (made) commit(made[0])
    return set({ guide: 1 })
  }
  if (step === 1) {
    const button = id && trackFor(c.animation, id) ? drawButton(id) : null
    if (!button) return endGuide()
    openDrawMenu(button)
    return set({ guide: 2 })
  }
  if (step === 2) {
    if (!drawMenu) return endGuide()
    pickTool(c, drawMenu.targetId, 'ring', commit)
    return set({ guide: 3 })
  }
  if (step === 3) return set({ playing: true, guide: 4 })
  const button = byGuide('export') as HTMLButtonElement | null
  if (button && !button.disabled) button.click()
  endGuide()
}

export function TimelineGuide() {
  const c = useDirector((s) => s.composition)!
  const selected = useDirector((s) => s.selected)
  const { guide: step, collapsed, drawMenu, playing, set } = useTimeline()
  const target = guideTarget(c, selected)
  const bubble = useRef<HTMLDivElement>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [, setTick] = useState(0)

  useEffect(() => {
    if (step === null && target && !guideSeen()) set({ guide: 0 })
  }, [step, target])

  useEffect(() => {
    if (step === null) return
    const to = followGuide(step, { owned: ownsTrack(c, selected), menu: !!drawMenu, bound: !!target && pathBound(c, target), playing })
    if (to === null) endGuide()
    else if (to !== undefined) set({ guide: to })
  })

  useEffect(() => {
    const editor = document.querySelector('.d3-editor')
    if (!editor) return
    const ro = new ResizeObserver(() => setTick((n) => n + 1))
    ro.observe(editor)
    return () => ro.disconnect()
  }, [])

  useLayoutEffect(() => {
    const el = step === null || collapsed ? null : anchorOf(step, target)
    if (!el) {
      setSpot(null)
      return
    }
    const r = el.getBoundingClientRect()
    const icon = (el.querySelector('svg') ?? el).getBoundingClientRect()
    const { width, dx } = STEPS[step!]
    const w = Math.min(width, innerWidth - EDGE * 2)
    const x = icon.left + icon.width / 2
    const above = r.top - (bubble.current?.offsetHeight ?? 112) - 2
    const to = { left: clamp(x + dx, EDGE, innerWidth - w - EDGE), top: above >= EDGE ? above : clamp(r.bottom + 14, EDGE, innerHeight - 120), width: w, x, y: icon.top + icon.height / 2 }
    setSpot((p) => (p && (Object.keys(to) as (keyof Spot)[]).every((k) => Math.abs(p[k] - to[k]) < 0.5) ? p : to))
  })

  if (step === null || !spot) return null
  const last = step === STEPS.length - 1
  return createPortal(
    <div className="d3g">
      <div ref={bubble} className="d3g-bubble" style={{ left: spot.left, top: spot.top, width: spot.width }} onPointerDown={(e) => e.stopPropagation()}>
        <p>{t(`d3t.guide.${step + 1}`)}</p>
        <div className="d3g-foot">
          <span>{step + 1}/{STEPS.length}</span>
          <button type="button" onClick={endGuide}>{t('d3t.guide.skip')}</button>
          <button type="button" className="is-primary" onClick={() => next(step)}>{t(last ? 'd3t.guide.done' : 'd3t.guide.next')}</button>
        </div>
      </div>
      <span className="d3g-ring" style={{ left: spot.x - RING / 2, top: spot.y - RING / 2 }}><i /></span>
    </div>,
    document.body,
  )
}
