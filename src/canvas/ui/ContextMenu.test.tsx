import { ReactFlowProvider } from '@xyflow/react'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { node as make } from '../../__tests__/graph'
import { serveReel } from '../../__tests__/reelApi'
import { AssetDialogs } from '../../library/ui/AssetDialogs'
import type { ReelNode } from '../store'
import { ContextMenu, type ContextTarget } from './ContextMenu'

const fox = make('image', { name: 'Fox', prompt: 'a fennec girl', outputs: ['/fox.png'] })

const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 0)) })

async function open(target: ContextTarget) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(<ReactFlowProvider><ContextMenu target={target} onClose={() => {}} onAdd={() => {}} /><AssetDialogs /></ReactFlowProvider>))
  const row = (label: string) => [...document.querySelectorAll<HTMLButtonElement>('.cr-context .cr-menu-item')].find((b) => b.textContent === label)!
  return { row, unmount: () => act(async () => root.unmount()) }
}

const onNode = (node: ReelNode) => open({ at: { x: 10, y: 10 }, node })

afterEach(() => vi.mocked(fetch).mockReset())

describe('ContextMenu assets and subjects', () => {
  it('shows both items on every node, enabled by what the node holds', async () => {
    serveReel()
    const cases: [ReelNode, boolean, boolean][] = [
      [fox, true, true],
      [make('video', { outputs: ['/run.mp4'] }), true, true],
      [make('audio', { outputs: ['/a.mp3'] }), true, false],
      [make('text', { text: 'snow' }), true, false],
      [make('text', { text: ' ' }), false, false],
      [make('image'), false, false],
      [make('image', { outputs: ['/fox.png'], job: { id: 'p', started: 1, result: '' } }), false, false],
      [make('script'), false, false],
      [make('group'), false, false],
    ]
    for (const [node, save, subject] of cases) {
      const menu = await onNode(node)
      expect([node.type, !menu.row('context.saveAsset').disabled, !menu.row('context.createSubject').disabled]).toEqual([node.type, save, subject])
      await menu.unmount()
    }
  })

  it('opens the save dialog named after the node and saves it as a new asset', async () => {
    const reel = serveReel()
    const menu = await onNode(fox)
    await act(async () => menu.row('context.saveAsset').click())
    await settle()
    expect(document.querySelector('.cr-save-asset header')!.textContent).toBe('massets.saveTitle')
    expect(document.querySelector<HTMLInputElement>('.cr-asset-name input')!.value).toBe('Fox')
    await act(async () => document.querySelector<HTMLButtonElement>('.cr-save-asset .is-primary')!.click())
    await settle()
    expect(reel.items['media-assets']).toMatchObject([{ name: 'Fox', type: 'other', cover: '/fox.png', items: [{ type: 'image', data: { name: 'Fox', outputs: ['/fox.png'] } }] }])
    expect(document.querySelector('.cr-save-asset')).toBeNull()
    await menu.unmount()
  })

  it('opens the subject dialog with the picture and saves nothing by itself', async () => {
    const reel = serveReel()
    const menu = await onNode(fox)
    await act(async () => menu.row('context.createSubject').click())
    await settle()
    expect([...document.querySelectorAll<HTMLImageElement>('.cr-subj-slots img')].map((i) => i.getAttribute('src'))).toEqual(['/fox.png'])
    expect(document.querySelector<HTMLInputElement>('.cr-subj-field input')!.value).toBe('')
    expect(reel.requests.filter((r) => r.method !== 'GET')).toEqual([])
    await act(async () => document.querySelector<HTMLButtonElement>('.cr-subj header button')!.click())
    await settle()
    expect(document.querySelector('.cr-ask-dialog b')!.textContent).toBe('subj.exitTitle')
    await act(async () => document.querySelector<HTMLButtonElement>('.cr-ask-dialog .is-primary')!.click())
    await settle()
    expect(document.querySelector('.cr-subj')).toBeNull()
    await menu.unmount()
  })

  it('shows the save item disabled on the empty canvas', async () => {
    serveReel()
    const menu = await open({ at: { x: 10, y: 10 }, flow: { x: 0, y: 0 } })
    expect(menu.row('context.saveAsset').disabled).toBe(true)
    await menu.unmount()
  })
})
