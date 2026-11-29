import { create } from 'zustand'

import type { Preview } from '../platform/gateway/binary'

/** latest latent preview per prompt id, as an object URL */
export const usePreview = create<Record<string, string>>(() => ({}))

let executing: string | null = null

export const setExecuting = (promptId: string | null) => { executing = promptId }

/** a frame without a prompt id (older ComfyUI) belongs to the prompt that is executing */
export function showPreview({ blob, promptId }: Preview, owns: (promptId: string) => boolean) {
  const id = promptId ?? executing
  if (!id || !owns(id)) return
  const old = usePreview.getState()[id]
  usePreview.setState({ [id]: URL.createObjectURL(blob) })
  if (old) URL.revokeObjectURL(old)
}

export function clearPreview(promptId: string) {
  const url = usePreview.getState()[promptId]
  if (!url) return
  usePreview.setState(({ [promptId]: _, ...rest }) => rest, true)
  URL.revokeObjectURL(url)
}
