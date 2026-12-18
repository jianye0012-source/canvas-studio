import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { TreeLabel } from './TreeLabel'

async function edit(key: string, value: string) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const names: string[] = []
  await act(async () => root.render(<TreeLabel text="Ann" onRename={(n) => names.push(n)} />))
  await act(async () => host.querySelector('span')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })))
  const input = host.querySelector('input')!
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  })
  await act(async () => input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })))
  const shown = host.querySelector('span')?.textContent
  act(() => root.unmount())
  host.remove()
  return { names, shown }
}

it('renames on Enter', async () => {
  expect(await edit('Enter', ' Bob ')).toEqual({ names: ['Bob'], shown: 'Ann' })
})

it('drops the edit on Esc', async () => {
  expect(await edit('Escape', 'Bob')).toEqual({ names: [], shown: 'Ann' })
})
