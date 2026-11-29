import { useEffect } from 'react'

import { videoDims } from '../../../platform/media'
import { areaLook, editTarget, firstFrameMask, type Target } from '../subjectPreview'
import { patchMark, useSubject, type MarkPreview, type SubjectMark } from './SubjectMarks'
import type { SubjectMode } from './SubjectPanel'

const NOUN_WAIT_MS = 900
const TINT = 'rgba(64, 156, 255, 0.55)'

const timers = new Map<string, ReturnType<typeof setTimeout>>()
const found = new Map<string, HTMLCanvasElement>()

/** The area a click selects on the reference frame (white on transparent, the video's size): the named part once it is found. */
export const markMask = (id: string) => found.get(id)

/** What the base preview of a mark depends on. */
const placeOf = (m: SubjectMark) => JSON.stringify(m.box ?? m.points)

function tinted(mask: HTMLCanvasElement): string {
  const c = document.createElement('canvas')
  c.width = mask.width
  c.height = mask.height
  const g = c.getContext('2d')!
  g.fillStyle = TINT
  g.fillRect(0, 0, c.width, c.height)
  g.globalCompositeOperation = 'destination-in'
  g.drawImage(mask, 0, 0)
  return c.toDataURL('image/png')
}

/** A box to modify changes the area it covers, so its preview is the box itself. */
function boxOverlay([x, y, w, h]: [number, number, number, number]): string {
  const c = document.createElement('canvas')
  c.width = 1000
  c.height = 1000
  const g = c.getContext('2d')!
  g.fillStyle = TINT
  g.fillRect(x * 1000, y * 1000, w * 1000, h * 1000)
  return c.toDataURL('image/png')
}

const current = (id: string) => useSubject.getState().marks.find((m) => m.id === id)

function setPreview(id: string, place: string, fn: (p: MarkPreview) => MarkPreview) {
  patchMark(id, (m) => (placeOf(m) === place ? { ...m, preview: fn(m.preview ?? { state: 'busy' }) } : m))
}

/** The area a click or a box selects on the first frame, and for a click the box of the object it found. */
async function showBase(src: string, m: SubjectMark, mode: SubjectMode, at: number) {
  const place = placeOf(m)
  const { box } = m
  if (mode === 'modify' && box) return setPreview(m.id, place, () => ({ state: 'ready', overlay: boxOverlay(box) }))
  setPreview(m.id, place, () => ({ state: 'busy' }))
  const target: Target = m.box ? { box: m.box } : { point: m.points[0] }
  try {
    const [w, h] = await videoDims(src)
    const hit = await firstFrameMask(src, target, w, h, at)
    if (hit) found.set(m.id, hit.mask)
    setPreview(m.id, place, () => (hit ? { state: 'ready', overlay: tinted(hit.mask), ...(m.box ? {} : { scope: hit.box }) } : { state: 'failed' }))
  } catch {
    setPreview(m.id, place, () => ({ state: 'failed' }))
  }
}

/** For a click with an instruction: the part the instruction names, found inside the clicked object's box; the whole object when no agent can name it. */
async function showPart(src: string, m: SubjectMark, at: number) {
  const place = placeOf(m)
  const text = m.text.trim()
  const scope = m.preview?.scope
  if (!scope) return
  const still = (p: MarkPreview) => current(m.id)?.text.trim() === text && p.nounFrom === text
  setPreview(m.id, place, (p) => ({ ...p, state: 'busy', nounFrom: text }))
  let noun: string
  let look: string
  try {
    ({ noun, look } = await editTarget(text))
  } catch {
    return setPreview(m.id, place, (p) => (still(p) ? { ...p, state: 'ready', noun: undefined, whole: 'noAgent' } : { ...p, state: 'ready' }))
  }
  try {
    const [w, h] = await videoDims(src)
    const hit = await firstFrameMask(src, { noun, scope }, w, h, at)
    if (hit && current(m.id)?.text.trim() === text) found.set(m.id, hit.mask)
    setPreview(m.id, place, (p) => (!still(p) ? { ...p, state: 'ready' } : hit
      ? { ...p, state: 'ready', overlay: tinted(hit.mask), noun, look, whole: undefined }
      : { ...p, state: 'ready', noun: undefined, whole: 'notFound' }))
  } catch {
    setPreview(m.id, place, (p) => (still(p) ? { ...p, state: 'ready', noun: undefined, whole: 'notFound' } : { ...p, state: 'ready' }))
  }
}

/** For a box or brush mark with an instruction: what the area shows after the edit, in English, for the prompt. */
async function showArea(m: SubjectMark) {
  const place = placeOf(m)
  const text = m.text.trim()
  const still = (p: MarkPreview) => current(m.id)?.text.trim() === text && p.nounFrom === text
  setPreview(m.id, place, (p) => ({ ...p, state: 'busy', nounFrom: text }))
  try {
    const look = await areaLook(text)
    setPreview(m.id, place, (p) => (still(p) ? { ...p, state: 'ready', look, whole: undefined } : { ...p, state: 'ready' }))
  } catch {
    setPreview(m.id, place, (p) => (still(p) ? { ...p, state: 'ready', look: undefined, whole: 'noAgent' } : { ...p, state: 'ready' }))
  }
}

const isArea = (m: SubjectMark) => !!m.box || m.strokes.length > 0

/**
 * Shows each click or box mark's selected area on the first frame before the edit runs. In modify mode a click's instruction is read for
 * the part it changes (a jacket on a person), which is then found inside the clicked object, so only that part is redrawn.
 */
export function useMarkPreviews(src: string, mode: SubjectMode, at = 0) {
  const marks = useSubject((s) => s.marks)
  useEffect(() => {
    for (const m of marks) {
      if (!m.preview && !m.strokes.length) {
        void showBase(src, m, mode, at)
        continue
      }
      const text = m.text.trim()
      const ready = !m.preview || m.preview.state === 'ready'
      if (mode !== 'modify' || !text || !ready || m.preview?.nounFrom === text || (!isArea(m) && !m.preview)) continue
      clearTimeout(timers.get(m.id))
      timers.set(m.id, setTimeout(() => {
        timers.delete(m.id)
        const now = current(m.id)
        if (now && now.text.trim() === text) void (isArea(now) ? showArea(now) : showPart(src, now, at))
      }, NOUN_WAIT_MS))
    }
  }, [marks, src, mode, at])
  useEffect(() => () => {
    for (const timer of timers.values()) clearTimeout(timer)
    timers.clear()
    found.clear()
  }, [])
}

/**
 * A modify mark whose instruction has not been read yet: the part it names (or the whole-object fallback) is not decided, so a submit
 * now would edit the whole object. A mark whose selection failed has nothing to wait for.
 */
export const reading = (m: SubjectMark) => {
  const text = m.text.trim()
  if (!text || m.preview?.state === 'failed' || (!m.preview && !m.strokes.length)) return false
  return !m.preview || m.preview.state === 'busy' || m.preview.nounFrom !== text
}

export const previewBusy = (marks: SubjectMark[]) => marks.some((m) => m.preview?.state === 'busy' || timers.has(m.id))
