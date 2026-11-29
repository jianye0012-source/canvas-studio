import { describe, expect, it, vi } from 'vitest'

import { media, node } from '../../__tests__/graph'
import { deleteFromMenu } from './nodeActions'

const answer = async (label: string) => {
  await vi.waitFor(() => expect(document.querySelector('.cr-ask-mask')).not.toBeNull())
  const text = document.querySelector('.cr-ask-mask')!.textContent ?? ''
  const button = [...document.querySelectorAll<HTMLButtonElement>('.cr-ask-mask button')].find((b) => b.textContent === label)!
  button.click()
  return text
}

describe('deleteFromMenu', () => {
  it('asks the opening question for a video that has a creative opening', async () => {
    const opening = { title: 'T', keyframeSec: 0, versions: [{ id: 'v', created: 1, source: 'design' as const, kind: 'image' as const, url: media('k.png') }] }
    const video = node('video', { outputs: [media('clip.mp4')], opening })
    const remove = vi.fn<(nodes: unknown[]) => Promise<void>>(async () => {})
    const done = deleteFromMenu(video, remove)
    expect(await answer('op.deleteNodeConfirm')).toContain('op.deleteNodeTitle')
    await done
    expect(remove).toHaveBeenCalledWith([video])
  })

  it('asks the content question for a picture', async () => {
    const image = node('image', { outputs: [media('a.png')] })
    const remove = vi.fn<(nodes: unknown[]) => Promise<void>>(async () => {})
    const done = deleteFromMenu(image, remove)
    expect(await answer('parity.deleteConfirm')).toContain('parity.deleteContentTitle')
    await done
    expect(remove).toHaveBeenCalled()
  })
})
