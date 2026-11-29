/** A click on a node's + handle opens the add menu for a node on that side; the canvas registers the opener. */
let open: (id: string, source: boolean, at: { x: number; y: number }) => void = () => {}

export function setHandleMenu(fn: typeof open) {
  open = fn
}

export const openHandleMenu = (id: string, source: boolean, at: { x: number; y: number }) => open(id, source, at)
