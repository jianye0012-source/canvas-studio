import { afterEach, describe, expect, it, vi } from 'vitest'

import { download, saveAs, saveBlob } from './download'

const clicks = () => {
  const seen: { href: string; name: string }[] = []
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { seen.push({ href: this.href, name: this.download }) })
  return seen
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('download', () => {
  it('saves a link under the given name', () => {
    const seen = clicks()
    saveAs('/view?filename=a.png', 'b.png')
    expect(seen).toEqual([{ href: `${location.origin}/view?filename=a.png`, name: 'b.png' }])
  })

  it('names a view url after its file', () => {
    const seen = clicks()
    download('/api/view?filename=shot%201.mp4&type=output')
    download('/api/view?type=output')
    expect(seen.map((s) => s.name)).toEqual(['shot 1.mp4', 'download'])
  })

  it('keeps a blob url alive for a minute', () => {
    vi.useFakeTimers()
    const seen = clicks()
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    const revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    saveBlob(new Blob(['x']), 'x.txt')
    expect(seen).toEqual([{ href: 'blob:x', name: 'x.txt' }])
    vi.advanceTimersByTime(59_000)
    expect(revoke).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1_000)
    expect(revoke).toHaveBeenCalledWith('blob:x')
  })
})
