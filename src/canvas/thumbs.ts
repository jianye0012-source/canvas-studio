const SIZES = [256, 512, 1024]

export const thumbSize = (px: number) => SIZES.find((s) => px <= s) ?? null

export const isViewUrl = (src: string) => /^\/(api\/)?view\?/.test(src)

export const zoomStep = (zoom: number) => 2 ** Math.ceil(Math.log2(Math.max(zoom, 1 / 64)))

export function previewUrl(src: string, width: number, step: number, dpr = 1): string {
  const size = thumbSize(width * step * dpr)
  return size && isViewUrl(src) ? `/comfyreel/thumb?${new URLSearchParams({ url: src, max: String(size) })}` : src
}
