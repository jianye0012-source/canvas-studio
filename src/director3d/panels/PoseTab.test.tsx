import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { newComposition } from '../model'
import { addCharacter } from '../ops'
import { PoseTab } from './PoseTab'

it('a SAM character gets bone controls only, as presets and joint sliders do not move it', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const [c] = addCharacter(newComposition('Main'), 'mannequin')
  const plain = c.characters[0]
  const sam = { ...plain, samSkinnedMesh: { format: 'glb' as const, url: '/sam.glb' } }
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<PoseTab character={plain} />))
  expect(host.querySelector('.d3-pose-grid')).not.toBeNull()
  await act(async () => root.render(<PoseTab character={sam} />))
  expect(host.querySelector('.d3-pose-grid')).toBeNull()
  expect(host.querySelector('.d3-pose-group')).toBeNull()
  expect(host.querySelector('.d3m-bones')).not.toBeNull()
  act(() => root.unmount())
})
