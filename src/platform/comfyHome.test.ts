import { describe, expect, it } from 'vitest'

import { comfyUiUrl } from './comfyHome'

describe('comfyUiUrl', () => {
  it('leads from any ComfyReel page to the ComfyUI it is served by', () => {
    expect(comfyUiUrl('http://127.0.0.1:8188/comfyreel/')).toBe('http://127.0.0.1:8188/')
    expect(comfyUiUrl('http://127.0.0.1:8188/comfyreel/?project=abc&view=projects')).toBe('http://127.0.0.1:8188/')
    expect(comfyUiUrl('http://192.168.0.86:8240/comfyreel/?studio=s1')).toBe('http://192.168.0.86:8240/')
  })

  it('keeps a sub-path the server sits behind', () => {
    expect(comfyUiUrl('https://example.org/tools/comfy/comfyreel/?project=a')).toBe('https://example.org/tools/comfy/')
  })

  it('falls back to the root', () => {
    expect(comfyUiUrl('http://localhost:5173/')).toBe('http://localhost:5173/')
  })
})
