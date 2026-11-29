import { call } from '../platform/gateway/api'

const sizes = new Map<string, Promise<[number, number] | null>>()

export function rememberSize(src: string, width: number, height: number) {
  sizes.set(src, Promise.resolve([width, height]))
}

export function sizeOf(src: string): Promise<[number, number] | null> {
  let hit = sizes.get(src)
  if (!hit) {
    hit = call<{ width: number; height: number }>(`/comfyreel/thumb/size?${new URLSearchParams({ url: src })}`)
      .then((r) => (r ? [r.width, r.height] as [number, number] : null), () => null)
      .then((size) => { if (!size) sizes.delete(src); return size })
    sizes.set(src, hit)
  }
  return hit
}
