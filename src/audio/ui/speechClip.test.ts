import { describe, expect, it } from 'vitest'

import type { ReelNode } from '../../canvas/store'
import { speechClip } from './CloneVoice'

const audio = (data: Record<string, unknown>) => ({ id: 'a', type: 'audio', position: { x: 0, y: 0 }, data: { name: 'Clip', outputs: ['/api/view?filename=a.flac'], current: 0, model: 'kokoro', ...data } }) as unknown as ReelNode

describe('speechClip', () => {
  it('offers voice-overs, split-out vocals and uploads, never music or sound effects', () => {
    expect(speechClip(audio({ genKey: 'k', model: 'kokoro' }))).toBe(true)
    expect(speechClip(audio({ genKey: 'k', model: 'index-tts' }))).toBe(true)
    expect(speechClip(audio({}))).toBe(true)
    expect(speechClip(audio({ op: { type: 'separate', stem: 'vocals' } }))).toBe(true)
    expect(speechClip(audio({ genKey: 'k', model: 'ace-step' }))).toBe(false)
    expect(speechClip(audio({ genKey: 'k', model: 'stable-audio' }))).toBe(false)
    expect(speechClip(audio({ op: { type: 'separate', stem: 'sfx' } }))).toBe(false)
  })
})
