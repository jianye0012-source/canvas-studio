import { describe, expect, it } from 'vitest'

import { imageDims, isSvg, loadImage, openVideo, seek, videoDims } from './media'

describe('media', () => {
  it('tells an SVG file by its name', () => {
    expect(isSvg('/api/view?filename=vectorize_00001_.svg&subfolder=comfyreel&type=output')).toBe(true)
    expect(isSvg('/api/view?filename=LOGO.SVG&type=input')).toBe(true)
    expect(isSvg('/api/view?filename=a.png&type=output')).toBe(false)
    expect(isSvg('/api/view?filename=svg.png&type=output')).toBe(false)
    expect(isSvg('blob:http://localhost/x')).toBe(false)
  })

  it('reads image sizes', async () => {
    expect(await imageDims('/a.png?w=640&h=360')).toEqual([640, 360])
    expect((await loadImage('/b.png?w=20&h=10')).naturalWidth).toBe(20)
  })

  it('reads video size and duration', async () => {
    expect(await videoDims('/a.mp4?w=1280&h=720&d=6')).toEqual([1280, 720, 6])
  })

  it('opens videos muted, preloading only what it waits for', async () => {
    const meta = await openVideo('/a.mp4')
    expect([meta.muted, meta.preload]).toEqual([true, 'metadata'])
    const data = await openVideo('/a.mp4', 'data')
    expect(data.preload).toBe('auto')
  })

  it('seeks no further than just before the end', async () => {
    const v = await openVideo('/a.mp4?d=4')
    for (const [to, at] of [[10, 3.95], [1.5, 1.5], [0, 0]]) {
      const done = seek(v, to)
      expect(v.currentTime).toBeCloseTo(at)
      v.onseeked!(new Event('seeked'))
      await done
    }
  })
})
