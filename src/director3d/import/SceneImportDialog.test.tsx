import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'

import { SceneImportDialog } from './SceneImportDialog'

it('takes the keys when it opens and closes on Escape without the editor seeing it', async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const onClose = vi.fn<() => void>()
  const editor = vi.fn<() => void>()
  await act(async () => root.render(<div onKeyDown={editor}><SceneImportDialog nodeId="n" onClose={onClose} /></div>))
  const dialog = document.querySelector<HTMLElement>('.cr-d3i')!
  expect(document.activeElement).toBe(dialog)
  await act(async () => dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })))
  expect(onClose).toHaveBeenCalledOnce()
  expect(editor).not.toHaveBeenCalled()
  act(() => root.unmount())
  host.remove()
})
