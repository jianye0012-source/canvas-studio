import { useEffect } from 'react'
import { create } from 'zustand'

export type MaskTool = 'element' | 'inpaint' | 'erase'

export const ACTION_BRUSH = 'actionMask'

interface ToolState {
  node: string | null
  tool: string | null
  open: (node: string, tool: string) => void
  close: () => void
}

export const useTool = create<ToolState>((set) => ({
  node: null,
  tool: null,
  open: (node, tool) => set({ node, tool }),
  close: () => set({ node: null, tool: null }),
}))

export const useActiveTool = (id: string) => useTool((s) => (s.node === id ? s.tool : null))

const writing = (el: EventTarget | null) => el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && el.type === 'text')
  ? el.value !== ''
  : el instanceof HTMLElement && el.isContentEditable

export function useUndoKeys(undo: () => void, redo: () => void) {
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase()
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (k !== 'z' && k !== 'y') || writing(e.target)) return
      e.preventDefault()
      e.stopPropagation()
      if (k === 'z' && !e.shiftKey) undo()
      else redo()
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [undo, redo])
}
