import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { MAIN_CAMERA_ID, newComposition, type Screenshot } from '../model'
import { addCamera, updateEntity } from '../ops'
import { useDirector } from '../store'
import { ShotsTab } from './ShotsTab'

const shot = (id: string, cameraId: string): Screenshot => ({ id, label: id, imageUrl: `/${id}.jpg`, createdAt: 0, cameraId, hasPanorama: false, panoramaSource: 'none' })

it('lists the shots of every camera by camera and clears them all after an inline confirm', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const [c, second] = addCamera(newComposition('Main'), { label: 'B' })
  const main = updateEntity(c, { kind: 'camera', id: MAIN_CAMERA_ID }, { screenshots: [shot('a1', MAIN_CAMERA_ID), shot('a2', MAIN_CAMERA_ID)] })
  const withShots = updateEntity(main, { kind: 'camera', id: second }, { screenshots: [shot('b1', second)] })
  useDirector.getState().open('n1', withShots)
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<ShotsTab />))
  expect([...host.querySelectorAll('.d3-shot-group')].map((g) => g.querySelectorAll('img').length)).toEqual([2, 1])
  expect([...host.querySelectorAll('figcaption')].map((f) => f.textContent)).toEqual(['Main-a1', 'Main-a2', 'B-b1'])
  const shots = () => useDirector.getState().composition!.cameras.flatMap((e) => e.screenshots)
  await act(async () => host.querySelector<HTMLButtonElement>('.d3-shot-clear > button')!.click())
  expect(host.querySelector('.d3-confirm-pop')).not.toBeNull()
  expect(shots()).toHaveLength(3)
  await act(async () => host.querySelector<HTMLButtonElement>('.d3-danger')!.click())
  expect(shots()).toHaveLength(0)
  expect(host.querySelector('.d3-confirm-pop')).toBeNull()
  act(() => root.unmount())
})
