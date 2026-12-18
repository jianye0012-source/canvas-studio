import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { MAIN_CAMERA_ID, newComposition } from '../model'
import { addCharacter, addEmptyObject, addProp } from '../ops'
import { useDirector } from '../store'
import { CameraPanel } from './CameraPanel'

it('the FOV field runs from 15 to 90 in whole degrees', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  useDirector.getState().open('n', newComposition('Main'))
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<CameraPanel id={MAIN_CAMERA_ID} />))
  const fov = host.querySelector<HTMLInputElement>('input[type=range]')!
  expect([fov.min, fov.max, fov.step]).toEqual(['15', '90', '1'])
  act(() => root.unmount())
})

it('offers people, empty objects and groups to look at, as the original does, and no props', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  let c = addCharacter(newComposition('Main'), 'mannequin', undefined, 0, { label: 'Ann' })[0]
  c = addProp(addEmptyObject(c)[0], 'car', undefined, { label: 'Car' })[0]
  useDirector.getState().open('n', c)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<CameraPanel id={MAIN_CAMERA_ID} />))
  await act(async () => host.querySelectorAll<HTMLButtonElement>('.d3-select')[2].click())
  expect([...document.querySelectorAll('.cr-menu-item')].map((b) => b.textContent)).toEqual(['d3.manualPoint', 'd3.manualRotation', 'Ann', 'd3.emptyLabel'])
  act(() => root.unmount())
  host.remove()
})
