import { describe, expect, it, vi } from 'vitest'

import { canvas, media, node } from '../__tests__/graph'
import { pendingAsset, rerunAsset } from '../charstudio/assets'
import { run } from './jobs'

vi.mock('../charstudio/assets', async (load) => ({ ...await load<typeof import('../charstudio/assets')>(), rerunAsset: vi.fn(async () => {}) }))

const link = (slot: 'expression' | 'turnaround' | 'fullBody') => ({ id: 'sub1', kind: 'character' as const, image: media('face.png'), state: 'old', slot })

describe('character sheet nodes', () => {
  it('make their sheet again instead of a picture from the character description', async () => {
    const sheet = canvas(node('image', { prompt: 'Retired imperial scholar, 68.', subject: link('expression'), error: 'Generation failed' }))
    await run(sheet.id)
    expect(rerunAsset).toHaveBeenCalledWith({ subject: 'sub1', state: 'old', kind: 'expression' })
  })

  it('are only the sheet slots still waiting for their result', () => {
    expect(pendingAsset(node('image', { subject: link('turnaround') }))).toEqual({ subject: 'sub1', state: 'old', kind: 'turnaround' })
    expect(pendingAsset(node('image', { subject: link('turnaround'), outputs: [media('sheet.png')] }))).toBeNull()
    expect(pendingAsset(node('image', { subject: link('fullBody') }))).toBeNull()
    expect(pendingAsset(node('image'))).toBeNull()
  })
})
