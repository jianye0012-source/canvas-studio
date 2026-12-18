import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { newComposition, vec } from '../model'
import { addCharacter } from '../ops'
import { scene, useDirector } from '../store'
import { useTimeline } from '../timelineState'
import { setKey, trackFor } from '../trackEdit'
import { Properties } from './Properties'

async function shown(patch = {}) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const [c, id] = addCharacter(newComposition('Main'), 'mannequin', undefined, 0, patch)
  useDirector.getState().open('n', c)
  useDirector.getState().select([id])
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<Properties />))
  return { host, root }
}

it('gives a built-in character a colour field that recolours it', async () => {
  const { host, root } = await shown()
  const input = host.querySelector<HTMLInputElement>('input[type=color]')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '#ff0000')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  expect(scene().characters[0].color).toBe('#ff0000')
  act(() => root.unmount())
})

it('gives uniform scale the 0.1-10 range in 0.05 steps', async () => {
  const { host, root } = await shown()
  const range = host.querySelector<HTMLInputElement>('input[type=range]')!
  expect([range.min, range.max, range.step]).toEqual(['0.1', '10', '0.05'])
  act(() => root.unmount())
})

it('shows a ground snap switch for a person only when the scene has a 3D space', async () => {
  const { host, root } = await shown()
  const toggle = () => host.querySelector<HTMLButtonElement>('[role=switch]')
  expect(toggle()).toBeNull()
  const c = scene()
  const space = { kind: 'mesh' as const, url: 'u', name: 'n', shDegree: 0 as const, position: vec(), rotation: vec(), scale: vec(1, 1, 1), groundSnap: true }
  await act(async () => useDirector.getState().commit({ ...c, environment: { ...c.environment, space } }))
  await act(async () => toggle()!.click())
  expect(scene().characters[0].panoramaGroundSnapEnabled).toBe(true)
  act(() => root.unmount())
})

it('shows the hex code in capitals after a fixed #, and titles the last picked of several people with their count', async () => {
  const { host, root } = await shown()
  expect(host.querySelector<HTMLInputElement>('.d3-hex input')!.value).toBe('4F8EF7')
  const [c, other] = addCharacter(scene(), 'female', undefined, 0, { label: 'Bea' })
  await act(async () => useDirector.getState().commit(c))
  await act(async () => useDirector.getState().select([scene().characters[0].id, other]))
  expect(host.querySelector('.d3-right-head')!.textContent).toBe('d3.titleCharacters')
  expect(host.querySelector('.d3-hint')!.textContent).toBe('d3.multiCharacters')
  expect(host.querySelector<HTMLInputElement>('.d3-hex input')!.value).toBe('F75353')
  act(() => root.unmount())
})

it('leaves the colour field out for an uploaded model', async () => {
  const { host, root } = await shown({ modelUrl: '/view?filename=hero.glb' })
  expect(host.querySelector('input[type=color]')).toBeNull()
  act(() => root.unmount())
})

it('swaps to the curve panel while a key segment of the selected object is open, and back once another object is selected', async () => {
  const { host, root } = await shown()
  const id = scene().characters[0].id
  let c = scene()
  for (const time of [0, 2]) c = setKey(c, id, ['position'], time, 'Camera', { position: { x: time, y: 0, z: 0 } })
  await act(async () => useDirector.getState().commit(c))
  const trackId = trackFor(scene().animation, id)!.track.id
  await act(async () => useTimeline.getState().set({ open: true, curve: { trackId, prop: 'position', span: [0, 2] } }))
  expect(host.querySelector('.d3-right-head')!.textContent).toBe('d3t.curveTitle')
  expect(host.querySelector('.d3t-curve-values input')).not.toBeNull()
  await act(async () => useDirector.getState().select([]))
  expect(useTimeline.getState().curve).toBeNull()
  expect(host.querySelector('.d3-right-head')!.textContent).toBe('d3.titleScene')
  useTimeline.getState().set({ open: false })
  act(() => root.unmount())
})
