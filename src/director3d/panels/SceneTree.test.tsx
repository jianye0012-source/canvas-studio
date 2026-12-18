import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it } from 'vitest'

import { newComposition } from '../model'
import { addCharacter, addEmptyObject, addProp, groupEntities } from '../ops'
import { useDirector } from '../store'
import { SceneTree } from './SceneTree'

async function tree() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const [a, ann] = addCharacter(newComposition('Cam'), 'mannequin', undefined, 0, { label: 'Ann' })
  const [b, bob] = addCharacter(a, 'mannequin', undefined, 0, { label: 'Bob' })
  const [c] = addEmptyObject(b)
  const [d] = addProp(c, 'mesh_cube', undefined, { label: 'Box' })
  const [e] = addCharacter(d, 'mannequin', undefined, 0, { label: 'Cy' })
  const [f] = groupEntities(e, [{ kind: 'character', id: ann }, { kind: 'character', id: bob }])!
  useDirector.getState().open('n', { ...f, characterGroups: f.characterGroups.map((g) => ({ ...g, label: 'Pair' })) })
  const host = document.createElement('div')
  const root = createRoot(host)
  await act(async () => root.render(<SceneTree />))
  const labels = () => [...host.querySelectorAll('.d3-tree-label')].map((el) => el.textContent)
  const search = async (text: string) => {
    const input = host.querySelector<HTMLInputElement>('.d3-search input')!
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text)
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
  }
  return { host, root, labels, search }
}

it('lists groups, then props, cameras, empty objects and people', async () => {
  const { root, labels } = await tree()
  expect(labels()).toEqual(['Pair', 'Ann', 'Bob', 'Box', 'Cam', expect.any(String), 'Cy'])
  act(() => root.unmount())
})

it('a right click on an unselected row acts on the selection and that row, leaving the selection as it was', async () => {
  const { host, root } = await tree()
  const row = (label: string) => [...host.querySelectorAll<HTMLElement>('.d3-tree-row')].find((r) => r.querySelector('.d3-tree-label')?.textContent === label)!
  const c = useDirector.getState().composition!
  const box = c.props[0].id
  const cy = c.characters.find((e) => e.label === 'Cy')!.id
  await act(async () => useDirector.getState().select([box]))
  await act(async () => row('Cy').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 50, clientY: 60 })))
  expect(useDirector.getState().selected).toEqual([box])
  const items = [...document.querySelectorAll<HTMLButtonElement>('.d3-ctx .cr-menu-item')]
  expect(items.map((b) => b.textContent)).toEqual(['d3.group', 'd3.toggleVisible', 'd3.toggleLock', 'd3.duplicate', 'd3.delete'])
  await act(async () => items[1].click())
  const after = useDirector.getState().composition!
  expect([after.props[0].visible, after.characters.find((e) => e.id === cy)!.visible]).toEqual([false, false])
  expect(document.querySelector('.d3-ctx')).toBeNull()
  await act(async () => row('Pair').dispatchEvent(new MouseEvent('contextmenu', { bubbles: true })))
  expect([...document.querySelectorAll('.d3-ctx .cr-menu-item')].map((b) => b.textContent)[0]).toBe('d3.ungroup')
  act(() => root.unmount())
})

it('opens a folded group while searching and says when nothing matches', async () => {
  const { host, root, labels, search } = await tree()
  await act(async () => host.querySelector<HTMLButtonElement>('.d3-tree-fold')!.click())
  expect(labels()).not.toContain('Bob')
  await search('bo')
  expect(labels()).toEqual(['Pair', 'Bob', 'Box'])
  await search('zzz')
  expect(labels()).toEqual([])
  expect(host.querySelector('.d3-empty-hint')).not.toBeNull()
  act(() => root.unmount())
})
