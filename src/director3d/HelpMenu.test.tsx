import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { Help } from './HelpMenu'

it('shows the shortcuts as the original card in two columns and puts it away on Escape or a click', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<Help />))
  const open = async () => {
    await act(async () => host.querySelector<HTMLButtonElement>('.d3-help-btn')!.click())
    const items = [...document.querySelectorAll<HTMLButtonElement>('.cr-menu-item')]
    expect(items.map((b) => b.textContent)).toEqual(['d3.shortcuts', 'd3.guide'])
    await act(async () => items[0].click())
  }
  await open()
  const columns = [...host.querySelectorAll('.d3-keys-cols > div')].map((c) => c.querySelectorAll('.d3-keys-row').length)
  expect(columns).toEqual([7, 6])
  await act(async () => document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(host.querySelector('.d3-keys')).toBeNull()
  await open()
  await act(async () => host.querySelector('.d3-keys-mask')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })))
  expect(host.querySelector('.d3-keys')).toBeNull()
  act(() => root.unmount())
  host.remove()
})
