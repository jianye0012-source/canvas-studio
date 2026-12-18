import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { dragValue, NumberBox } from './fields'

it('scales an axis drag by ten with Shift and a tenth with Alt, rounded to two decimals', () => {
  expect(dragValue(1, 10, 0.1, false, false)).toBe(2)
  expect(dragValue(1, 10, 0.1, true, false)).toBe(11)
  expect(dragValue(1, 10, 0.1, false, true)).toBe(1.1)
  expect(dragValue(0, 1, 0.333, false, false)).toBe(0.33)
})

it('commits typed text on Enter and drops it on Esc', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const calls: number[] = []
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<NumberBox value={1} onChange={(v) => calls.push(v)} />))
  const input = host.querySelector('input')!
  const type = async (text: string, key: string) => {
    await act(async () => input.focus())
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })) })
  }
  await type('5', 'Escape')
  expect([calls, document.activeElement === input]).toEqual([[], false])
  await type('3', 'Enter')
  expect(calls).toEqual([3])
  act(() => root.unmount())
  host.remove()
})

it('drags transiently and commits one step on release', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const calls: [number, boolean][] = []
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<NumberBox prefix="X" value={0} step={0.1} onChange={() => {}} onDrag={(v, transient) => calls.push([v, transient])} />))
  const axis = host.querySelector('.d3-num-axis')!
  const pointer = (type: string, clientX: number, init: PointerEventInit = {}) => axis.dispatchEvent(new PointerEvent(type, { bubbles: true, clientX, pointerId: 1, ...init }))
  await act(async () => {
    pointer('pointerdown', 0)
    pointer('pointermove', 5)
    pointer('pointermove', 5, { shiftKey: true })
    pointer('pointerup', 5)
  })
  expect(calls).toEqual([[0.5, true], [5, true], [5, false]])
  calls.length = 0
  await act(async () => {
    pointer('pointerdown', 0)
    pointer('pointerup', 0)
  })
  expect(calls).toEqual([])
  act(() => root.unmount())
})

it('hands the keys back to the editor when an axis letter is grabbed, so Ctrl+Z reaches it after the drag', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const keys: string[] = []
  await act(async () => root.render(
    <div className="editor" tabIndex={-1} onKeyDown={(e) => keys.push(e.key)}>
      <input className="other" />
      <NumberBox prefix="X" value={0} onChange={() => {}} onDrag={() => {}} />
    </div>,
  ))
  host.querySelector<HTMLInputElement>('.other')!.focus()
  await act(async () => host.querySelector('.d3-num-axis')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 })))
  expect(document.activeElement).toBe(host.querySelector('.editor'))
  await act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true })))
  expect(keys).toEqual(['z'])
  act(() => root.unmount())
  host.remove()
})
