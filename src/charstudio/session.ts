import { create } from 'zustand'

import { ASSET_KINDS, type AssetKind } from './assets'
import { cancelEdit, editImage, KEEP } from './edit'
import { blankLook, lookKey, lookParams, useLook } from './look'
import { addSubject, newState, stateImage, stateOf, updateSubject, useLibrary, type StateLook, type Subject } from '../library/library'
import { useReel } from '../canvas/store'

const HISTORY_MAX = 50

interface Session {
  subject: string
  state: string | null
  history: string[]
  index: number
  job: string | null
  busy: boolean
  error: string
}

export const useSession = create<Session>(() => ({ subject: '', state: null, history: [], index: 0, job: null, busy: false, error: '' }))

const sessionSubject = (): Subject | undefined => useLibrary.getState().subjects.find((s) => s.id === useSession.getState().subject)

export const working = () => {
  const { history, index } = useSession.getState()
  return history[index]
}

const loadLook = (s: Subject, state: string | null) => useLook.setState({ ...blankLook(), ...s.looks?.[lookKey(state)] }, true)

export function openSession(s: Subject, state: string | null = s.defaultState ?? null) {
  useSession.setState({ subject: s.id, state, history: [stateImage(s, state)], index: 0, job: null, busy: false, error: '' })
  loadLook(s, state)
}

export const dirty = () => useSession.getState().index > 0

export function step(d: number) {
  const { history, index, busy } = useSession.getState()
  if (busy) return
  useSession.setState({ index: Math.max(0, Math.min(history.length - 1, index + d)) })
}

export function push(image: string) {
  const { history, index } = useSession.getState()
  const next = [...history.slice(0, index + 1), image]
  const kept = next.length > HISTORY_MAX ? [next[0], ...next.slice(next.length - HISTORY_MAX + 1)] : next
  useSession.setState({ history: kept, index: kept.length - 1 })
}

export async function apply(instruction: string, reference?: string, from = working(), cutout = false): Promise<boolean> {
  const { busy, subject } = useSession.getState()
  if (busy) return false
  useSession.setState({ busy: true, job: null, error: '' })
  try {
    const out = await editImage(from, `${instruction} ${KEEP}`, reference, (job) => useSession.setState({ job }), undefined, cutout)
    if (useSession.getState().subject !== subject) return false
    push(out)
    return true
  } catch (e) {
    if (useSession.getState().subject === subject) useSession.setState({ error: e instanceof Error ? e.message : String(e) })
    return false
  } finally {
    const { job } = useSession.getState()
    if (job) useReel.getState().setProgress(job, null)
    if (useSession.getState().subject === subject) useSession.setState({ busy: false, job: null })
  }
}

export async function applyLook(instruction: string) {
  const look = useLook.getState()
  const source = look.source ?? useSession.getState().history[0]
  if (await apply(instruction, undefined, source)) useLook.setState({ source, applied: lookParams(useLook.getState()) })
}

export function cancel() {
  const { job } = useSession.getState()
  if (job) void cancelEdit(job)
}

const withImage = (x: StateLook, image: string): Partial<StateLook> => (x.image === image ? {} : { image, sheets: undefined })

export async function save(): Promise<AssetKind[]> {
  const { subject, state } = useSession.getState()
  const image = working()
  const look = useLook.getState()
  const before = stateOf(sessionSubject()!, state)
  await updateSubject(subject, (s) => ({
    ...(state ? { ...s, states: s.states?.map((x) => (x.id === state ? { ...x, ...withImage(x, image) } : x)) } : { ...s, ...withImage(s, image) }),
    looks: { ...s.looks, [lookKey(state)]: look },
    version: (s.version ?? 1) + 1,
    defaultState: state ?? undefined,
    fresh: undefined,
  }))
  useSession.setState({ history: [image], index: 0 })
  return ASSET_KINDS.filter((k) => before.image !== image || !before.sheets?.[k])
}

export async function saveAsNew(name: string): Promise<string | undefined> {
  const s = sessionSubject()
  if (!s) return
  const { id: _, created: __, ...rest } = s
  const look = stateOf(s, useSession.getState().state)
  const { image, sheets, voice, voiceStyle, voiceDrafts } = { ...look, ...withImage(look, working()) }
  return addSubject({ ...rest, image, sheets, voice, voiceStyle, voiceDrafts, name, states: [], looks: { default: useLook.getState() }, version: 1, defaultState: undefined, fresh: undefined })
}

export async function saveAsState(name: string) {
  const { subject, state: from } = useSession.getState()
  const look = stateOf(sessionSubject()!, from)
  const state = newState(name, { ...look, ...withImage(look, working()) })
  await updateSubject(subject, (s) => ({ ...s, states: [...(s.states ?? []), state], looks: { ...s.looks, [state.id]: useLook.getState() } }))
  useSession.setState({ state: state.id, history: [state.image], index: 0 })
}

export function switchState(state: string | null) {
  const s = sessionSubject()
  if (!s || useSession.getState().busy) return
  useSession.setState({ state, history: [stateImage(s, state)], index: 0, error: '' })
  loadLook(s, state)
}

export async function renameState(id: string, name: string) {
  await updateSubject(useSession.getState().subject, (s) => ({ ...s, states: s.states?.map((x) => (x.id === id ? { ...x, name } : x)) }))
}

export async function removeState(id: string) {
  await updateSubject(useSession.getState().subject, (s) => ({ ...s, states: s.states?.filter((x) => x.id !== id), defaultState: s.defaultState === id ? undefined : s.defaultState }))
  if (useSession.getState().state === id) switchState(null)
}
