import { create } from 'zustand'

import { readPref, writePref } from '../platform/gateway/userStore'

const PREF = 'tool-prompts'

/** The user's versions of the tools' fixed prompts, by prompt id; the built-in texts stay in the code. */
export const useToolPrompts = create<{ texts: Record<string, string> }>(() => ({ texts: {} }))

export async function loadToolPrompts() {
  useToolPrompts.setState({ texts: await readPref<Record<string, string>>(PREF, {}) })
}

/** The text a tool sends for one of its fixed prompts: the user's version when there is one, else the built-in one. */
export const toolPrompt = (id: string, builtin: string) => useToolPrompts.getState().texts[id]?.trim() || builtin

/** Saves the user's version of a prompt; null, an empty text or the built-in text itself goes back to the built-in one. */
export async function setToolPrompt(id: string, text: string | null, builtin: string) {
  const next = { ...useToolPrompts.getState().texts }
  if (text?.trim() && text.trim() !== builtin.trim()) next[id] = text
  else delete next[id]
  useToolPrompts.setState({ texts: next })
  await writePref(PREF, next)
}

/** Fills {name} and {0} placeholders; unknown ones stay as they are. */
export const fillPrompt = (template: string, values: Record<string, string>) => template.replace(/\{(\w+)\}/g, (all, key: string) => values[key] ?? all)
