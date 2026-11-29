let focusNodes: (ids: string[]) => void = () => {}

export function setFocusHandler(fn: (ids: string[]) => void) {
  focusNodes = fn
}

export const focusOn = (ids: string[]) => focusNodes(ids)
