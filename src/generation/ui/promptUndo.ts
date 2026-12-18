export interface Step { value: string; caret: number }

export interface Undo { stack: Step[]; index: number; at: number; typing: boolean }

const LIMIT = 100
const MERGE_MS = 350

export const undoState = (): Undo => ({ stack: [], index: -1, at: 0, typing: false })

function push(h: Undo, step: Step) {
  h.stack.length = h.index + 1
  if (h.stack[h.index]?.value !== step.value) h.stack.push(step)
  h.stack.splice(0, Math.max(0, h.stack.length - LIMIT))
  h.index = h.stack.length - 1
}

export function record(h: Undo, before: Step, after: Step, typing: boolean, now: number) {
  const join = typing && h.typing && now - h.at < MERGE_MS && h.index > 0 && h.stack[h.index].value === before.value
  push(h, before)
  if (join) h.stack[h.index] = after
  else push(h, after)
  h.typing = typing
  h.at = now
}

export function undo(h: Undo, current: Step): Step | undefined {
  if (h.stack[h.index]?.value !== current.value) push(h, current)
  h.typing = false
  if (h.index <= 0) return
  return h.stack[--h.index]
}

export function redo(h: Undo, current: Step): Step | undefined {
  h.typing = false
  if (h.stack[h.index]?.value !== current.value || h.index >= h.stack.length - 1) return
  return h.stack[++h.index]
}
