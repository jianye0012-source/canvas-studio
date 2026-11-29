import { describe, expect, it, vi } from 'vitest'

import { canvas, media, node } from '../__tests__/graph'
import { useReel } from '../canvas/store'
import { describeImages, describeLinked, textToMusic, textToVideo } from './textActions'
import { run } from '../generation/jobs'

vi.mock('../generation/jobs', async (load) => ({ ...(await load<typeof import('../generation/jobs')>()), run: vi.fn<() => Promise<void>>(async () => {}) }))

describe('empty text node actions', () => {
  it('text to video places a linked video next to the text and groups them', () => {
    const text = canvas(node('text', {}, 200))
    textToVideo(text.id)
    const { nodes, edges } = useReel.getState()
    const video = nodes.find((n) => n.type === 'video')!
    expect(video.position.x).toBeGreaterThan(text.position.x)
    expect(edges.some((e) => e.source === text.id && e.target === video.id)).toBe(true)
    expect(nodes.some((n) => n.type === 'group')).toBe(true)
  })

  it('text to music adds an ACE-Step audio node and fills the text', () => {
    const text = canvas(node('text'))
    textToMusic(text.id)
    const { nodes } = useReel.getState()
    expect(nodes.find((n) => n.type === 'audio')?.data.model).toBe('@music')
    expect(nodes.find((n) => n.id === text.id)?.data.text).not.toBe('')
  })

  it('describe links the picked picture into the text node', () => {
    const text = canvas(node('text', {}, 300))
    describeImages(text.id, [{ url: media('a.png'), kind: 'image', name: 'a', size: 100 }])
    const { nodes, edges } = useReel.getState()
    const image = nodes.find((n) => n.type === 'image')!
    expect(edges.some((e) => e.source === image.id && e.target === text.id)).toBe(true)
    expect(nodes.find((n) => n.id === text.id)?.data.prompt).not.toBe('')
  })

  it('describe runs on a linked picture without asking for files', () => {
    const lone = canvas(node('text'))
    expect(describeLinked(lone.id)).toBe(false)
    const text = canvas(node('text', {}, 300), [node('image', { outputs: [media('a.png')] })])
    expect(describeLinked(text.id)).toBe(true)
    expect(useReel.getState().nodes.find((n) => n.id === text.id)?.data.prompt).not.toBe('')
    expect(vi.mocked(run)).toHaveBeenCalledWith(text.id)
  })
})
