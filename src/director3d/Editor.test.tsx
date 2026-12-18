import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { onKey } from './Editor'
import type { DirectorEngine } from './engine'
import { newComposition } from './model'
import { NumberBox } from './panels/fields'
import { useDirector } from './store'

it('hands the focus back to the editor when a box lets go of it on Enter, so Ctrl Z reaches the editor', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<div className="d3-editor" tabIndex={-1} onKeyDown={onKey}><NumberBox value={1} onChange={() => {}} /></div>))
  const input = host.querySelector('input')!
  await act(async () => input.focus())
  await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })) })
  expect(document.activeElement).toBe(host.querySelector('.d3-editor'))
  await act(async () => input.focus())
  await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })) })
  expect(document.activeElement).toBe(input)
  act(() => root.unmount())
  host.remove()
})

it('redoes with Ctrl Shift Z only, as the original', () => {
  const c = newComposition('Main')
  useDirector.getState().open('n1', c)
  useDirector.setState({ engine: {} as DirectorEngine })
  useDirector.getState().commit({ ...c, characters: [] })
  const el = document.createElement('div')
  const press = (init: { key: string; ctrlKey: boolean; shiftKey?: boolean }) =>
    onKey({ shiftKey: false, metaKey: false, altKey: false, code: '', target: el, currentTarget: el, stopPropagation: () => {}, preventDefault: () => {}, ...init } as never)
  press({ key: 'z', ctrlKey: true })
  press({ key: 'y', ctrlKey: true })
  expect(useDirector.getState().future).toHaveLength(1)
  press({ key: 'Z', ctrlKey: true, shiftKey: true })
  expect(useDirector.getState().future).toHaveLength(0)
  useDirector.setState({ engine: null })
})
