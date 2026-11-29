export function comfyUiUrl(href = location.href): string {
  const url = new URL(href)
  const at = url.pathname.lastIndexOf('/comfyreel/')
  return new URL(at >= 0 ? url.pathname.slice(0, at + 1) : '/', url.origin).href
}

export async function backToComfyUI(save?: () => Promise<unknown>) {
  await save?.()
  location.assign(comfyUiUrl())
}
