import { describe, expect, it } from 'vitest'

import { cameraLod } from './cull'
import { isViewUrl, previewUrl, thumbSize, zoomStep } from './thumbs'

const SRC = '/api/view?filename=a.png&subfolder=comfyreel&type=output'

describe('zoom-sized previews', () => {
  it('rounds zoom up to a power of two', () => {
    expect([0.1, 0.25, 0.3, 0.6, 1, 1.5, 3].map(zoomStep)).toEqual([0.125, 0.25, 0.5, 1, 1, 2, 4])
  })

  it('picks the smallest thumb that covers the drawn size, or none past 1024', () => {
    expect([100, 256, 257, 512, 1000, 1024, 1025].map(thumbSize)).toEqual([256, 256, 512, 512, 1024, 1024, null])
  })

  it('uses a thumb for ComfyUI files drawn small and the file itself when drawn large', () => {
    expect(previewUrl(SRC, 350, 0.25, 2)).toBe(`/comfyreel/thumb?url=${encodeURIComponent(SRC)}&max=256`)
    expect(previewUrl(SRC, 350, 1, 1.75)).toBe(`/comfyreel/thumb?url=${encodeURIComponent(SRC)}&max=1024`)
    expect(previewUrl(SRC, 622, 1, 1.75)).toBe(SRC)
  })

  it('leaves other URLs alone', () => {
    expect(isViewUrl('/view?filename=a.png')).toBe(true)
    expect(previewUrl('blob:http://x/1', 100, 0.25)).toBe('blob:http://x/1')
    expect(previewUrl('data:image/png;base64,AA', 100, 0.25)).toBe('data:image/png;base64,AA')
  })
})

describe('far level of detail', () => {
  it('needs enough nodes and switches with hysteresis', () => {
    expect(cameraLod(0.2, 10, false)).toBe(false)
    expect(cameraLod(0.35, 100, false)).toBe(true)
    expect(cameraLod(0.4, 100, false)).toBe(false)
    expect(cameraLod(0.4, 100, true)).toBe(true)
    expect(cameraLod(0.43, 100, true)).toBe(false)
  })
})
