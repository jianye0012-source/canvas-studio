import { ReactFlowProvider } from '@xyflow/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { serveReel } from '../../__tests__/reelApi'
import { useLibrary } from '../../library/library'
import type { ReelNode } from '../store'
import { ContextMenu } from './ContextMenu'

const node = { id: 'img-1', type: 'image', position: { x: 0, y: 0 }, data: { name: 'Fox', prompt: 'a fennec girl', outputs: ['/fox.png'], current: 0 } } as unknown as ReelNode

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

async function open() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const onClose = vi.fn<() => void>()
  await act(async () => root.render(<ReactFlowProvider><ContextMenu target={{ at: { x: 10, y: 10 }, node }} onClose={onClose} onAdd={() => {}} /></ReactFlowProvider>))
  const row = [...document.querySelectorAll<HTMLButtonElement>('.cr-context .cr-menu-item')].find((b) => b.textContent === 'context.saveSubject')!
  return { row, onClose, unmount: () => act(async () => root.unmount()) }
}

const placed = () => useLibrary.getState().subjects.map((s) => [s.name, s.kind, s.folder])

afterEach(() => vi.mocked(fetch).mockReset())

describe('ContextMenu create subject', () => {
  it('puts the subject in Characters when the item itself is clicked', async () => {
    serveReel({ items: { subjects: [] } })
    const menu = await open()
    await act(async () => menu.row.click())
    await settle()
    expect(menu.onClose).toHaveBeenCalled()
    expect(placed()).toEqual([['Fox', 'character', undefined]])
    await menu.unmount()
  })

  it('lists every asset folder in a submenu and puts the subject in the one picked', async () => {
    serveReel({ items: { subjects: [] }, folders: [{ id: 'heroes', name: 'Heroes', root: 'character', parent: null }, { id: 'pretty', name: 'Pretty', root: null, parent: null }] })
    const menu = await open()
    await act(async () => menu.row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    await settle()
    const folders = () => [...document.querySelectorAll<HTMLButtonElement>('.cr-add-sub button')]
    expect(menu.row.getAttribute('aria-expanded')).toBe('true')
    expect(folders().map((b) => b.textContent)).toEqual([
      'library.kind.character', 'Heroes', 'library.kind.scene', 'library.kind.prop', 'library.kind.effect', 'library.kind.other', 'library.kind.none', 'Pretty',
    ])
    await act(async () => folders().find((b) => b.textContent === 'library.kind.scene')!.click())
    await settle()
    expect(placed()).toEqual([['Fox', 'scene', undefined]])
    await menu.unmount()
  })

  it('puts the subject in a folder the user made', async () => {
    serveReel({ items: { subjects: [] }, folders: [{ id: 'pretty', name: 'Pretty', root: null, parent: null }] })
    const menu = await open()
    await act(async () => menu.row.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })))
    await settle()
    await act(async () => [...document.querySelectorAll<HTMLButtonElement>('.cr-add-sub button')].find((b) => b.textContent === 'Pretty')!.click())
    await settle()
    expect(placed()).toEqual([['Fox', 'character', 'pretty']])
    await menu.unmount()
  })
})
