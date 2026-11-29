import { create } from 'zustand'

import { queuePrompt, waitForFiles } from '../platform/gateway/queue'
import { readPref, writePref } from '../platform/gateway/userStore'
import { editBase } from '../generation/base'
import { tasksOf } from '../generation/ops'
import { toolPrompt } from '../generation/toolPrompts'

export const VIEW_IDS = ['left', 'right', 'back', 'front', 'frontLeft', 'frontRight'] as const

export type ViewId = typeof VIEW_IDS[number]

const SAME = 'same appearance, outfit, proportions and plain background.'

export const VIEW_PROMPTS: Record<ViewId, string> = {
  left: `Turn the camera to the left side of the subject: show the same subject in left profile view, ${SAME}`,
  right: `Turn the camera to the right side of the subject: show the same subject in right profile view, ${SAME}`,
  back: `Turn the camera behind the subject: show the same subject from the back, ${SAME}`,
  front: `Turn the camera to the front of the subject: show the same subject in front view, facing the camera, ${SAME}`,
  frontLeft: `Turn the camera to the front left of the subject: show the same subject in a three-quarter view from the left, ${SAME}`,
  frontRight: `Turn the camera to the front right of the subject: show the same subject in a three-quarter view from the right, ${SAME}`,
}

export const DEFAULT_VIEWS: ViewId[] = ['left', 'right', 'back']

export interface ViewPrefs { views: ViewId[]; prompts: Partial<Record<ViewId, string>> }

const PREF = 'subject-views'

export const useViewPrefs = create<ViewPrefs & { loaded: boolean }>(() => ({ views: DEFAULT_VIEWS, prompts: {}, loaded: false }))

const isView = (v: unknown): v is ViewId => VIEW_IDS.includes(v as ViewId)

export function cleanViewPrefs(raw: unknown): ViewPrefs {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof ViewPrefs, unknown>>
  const views = Array.isArray(data.views) ? VIEW_IDS.filter((v) => (data.views as unknown[]).includes(v)) : DEFAULT_VIEWS
  const entries = Object.entries(data.prompts && typeof data.prompts === 'object' ? data.prompts : {})
  const prompts = Object.fromEntries(entries.filter(([k, v]) => isView(k) && typeof v === 'string' && v.trim() && v !== viewDefault(k)))
  return { views: views.length ? views : DEFAULT_VIEWS, prompts }
}

export async function loadViewPrefs(): Promise<ViewPrefs> {
  const state = useViewPrefs.getState()
  if (state.loaded) return state
  const prefs = cleanViewPrefs(await readPref<unknown>(PREF, null).catch(() => null))
  useViewPrefs.setState({ ...prefs, loaded: true })
  return prefs
}

export async function saveViewPrefs(next: ViewPrefs) {
  const prefs = cleanViewPrefs(next)
  useViewPrefs.setState({ ...next, loaded: true })
  await writePref(PREF, prefs)
}

/** A view's prompt when the subject has none of its own: the user's version from the Custom workflows dialog, else the built-in one. */
export const viewDefault = (view: ViewId) => toolPrompt(`views.${view}`, VIEW_PROMPTS[view])

export const viewPrompt = (prefs: ViewPrefs, view: ViewId) => prefs.prompts[view]?.trim() || viewDefault(view)

export const viewPrompts = (prefs: ViewPrefs) => VIEW_IDS.filter((v) => prefs.views.includes(v)).map((v) => viewPrompt(prefs, v))

const VIEW_RESOLUTION = 1024

/** One image per prompt, on the custom "edit" workflow when one is set; without prompts it uses the remembered views. */
export async function completeViews(image: string, prompts?: string[]): Promise<string[]> {
  const list = prompts ?? viewPrompts(await loadViewPrefs())
  const built = await editBase({ image, prompt: list[0], variants: list, tool: 'subjectViews' })
  const files = await Promise.all(tasksOf(built).map(async (task) => waitForFiles(await queuePrompt({ ...task, params: { ...task.params, resolution: VIEW_RESOLUTION > 1024 ? '2K' : '1K' } }))))
  return files.flat()
}
