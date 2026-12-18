import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { newComposition } from '../model'
import { useDirector } from '../store'
import { AddCharacterPanel } from './AddPanels'

async function panel() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  useDirector.getState().open('n', newComposition('Cam'))
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<div onKeyDown={(e) => e.stopPropagation()}><AddCharacterPanel /></div>))
  const row = (text: string) => [...host.querySelectorAll<HTMLButtonElement>('.d3-list-item')].find((b) => b.textContent?.includes(text))!
  return { host, root, row, done: () => { act(() => root.unmount()); host.remove() } }
}

it('opens the geometry list in place, keeps it open while adding, and shows one list at a time', async () => {
  const { host, row, done } = await panel()
  await act(async () => row('d3.geometry').click())
  const fold = host.querySelector('.d3-fold')!
  expect(fold.textContent).toContain('d3.prop.mesh_cube')
  await act(async () => [...fold.querySelectorAll('button')].find((b) => b.textContent === 'd3.prop.mesh_cube')!.click())
  expect(useDirector.getState().composition!.props.map((p) => p.assetId)).toEqual(['mesh_cube'])
  expect(host.querySelector('.d3-fold')).not.toBeNull()
  await act(async () => row('d3.props').click())
  expect(host.querySelectorAll('.d3-fold')).toHaveLength(1)
  expect(host.querySelector('.d3-fold')!.textContent).not.toContain('d3.prop.mesh_cube')
  done()
})

it('Escape closes the crowd dialog even inside an editor that stops key events', async () => {
  const { row, done } = await panel()
  const crowd = row('d3.crowd')
  await act(async () => crowd.click())
  expect(document.querySelector('.d3-crowd')).not.toBeNull()
  await act(async () => crowd.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(document.querySelector('.d3-crowd')).toBeNull()
  done()
})
