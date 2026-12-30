import { create } from 'zustand'

/**
 * How far a running job has got, by prompt id. Kept apart from the canvas store on purpose: progress
 * arrives many times a second, and a canvas write would re-evaluate every node on the canvas each time.
 */
export const useProgress = create<Record<string, number>>(() => ({}))

export function setProgress(promptId: string, value: number | null) {
  if (value === null) useProgress.setState(({ [promptId]: _, ...rest }) => rest, true)
  else if (useProgress.getState()[promptId] !== value) useProgress.setState({ [promptId]: value })
}
