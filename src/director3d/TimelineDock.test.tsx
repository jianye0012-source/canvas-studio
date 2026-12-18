import { act } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { expect, it } from 'vitest'

import { t } from '../platform/i18n'
import type { DirectorEngine } from './engine'
import { newComposition } from './model'
import { useDirector } from './store'
import { TimelineDock } from './TimelineDock'
import { useTimeline } from './timelineState'

it('shows times with two decimals or in ms, and holds the time box while playing', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const engine = { canvas: document.createElement('canvas'), root: new THREE.Group(), invalidate: () => {} } as unknown as DirectorEngine
  useDirector.getState().open('n1', newComposition('Main'))
  useDirector.setState({ engine })
  useTimeline.getState().set({ time: 0, playing: false, ms: false })
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<TimelineDock />))
  const boxes = () => [...host.querySelectorAll<HTMLInputElement>('.d3t-time input')].map((i) => i.value)
  expect(boxes()).toEqual(['0.00', '10.00'])
  await act(async () => useTimeline.getState().set({ playing: true, time: 1.5 }))
  expect(boxes()[0]).toBe('0.00')
  await act(async () => useTimeline.getState().set({ playing: false }))
  expect(boxes()[0]).toBe('1.50')
  await act(async () => [...host.querySelectorAll<HTMLButtonElement>('.d3t-time button')].find((b) => b.textContent === t('d3t.unitSeconds'))!.click())
  expect(boxes()).toEqual(['1500', '10000'])
  expect(host.querySelector('.d3t-tick.is-major em')!.textContent).toBe('0s')
  await act(async () => root.unmount())
  useTimeline.getState().set({ ms: false, time: 0 })
  useDirector.setState({ engine: null })
})
