import { act, createElement } from 'react'
import { createRoot } from 'react-dom/client'
import { describe, expect, it } from 'vitest'

import { canvas, media, node } from '../__tests__/graph'
import type { NodePatch } from '../canvas/store'
import { Toolbar } from './ui/Toolbar'
import { MODES } from './ui/tools'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

const label = (el: Element) => `${el.textContent ?? ''}${el.getAttribute('title') ? ` [${el.getAttribute('title')}]` : ''}${(el as HTMLButtonElement).disabled ? ' (disabled)' : ''}`

async function layout(kind: 'image' | 'video' | 'audio', src: string, data: NodePatch = {}) {
  const target = canvas(node(kind, { outputs: [src], ...data }))
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  await act(async () => root.render(createElement(Toolbar, { node: target, src })))
  await act(() => new Promise((r) => setTimeout(r, 10)))
  const out: string[] = []
  for (const el of host.children) {
    if (el.classList.contains('cr-tb-sep')) out.push('|')
    else if (el.classList.contains('cr-tb-split')) {
      await act(async () => { (el.querySelector('.cr-tb-split-more') as HTMLButtonElement).click() })
      const items = [...el.querySelectorAll('.cr-tb-menu > *')].map((i) => `${i.tagName === 'HR' ? '---' : `  ${label(i.matches('[role=menuitem]') ? i : i.querySelector('[role=menuitem]')!)}`}`)
      out.push(`split ${label(el.querySelector('button')!)}`, ...items)
      await act(async () => { (el.querySelector('.cr-tb-split-more') as HTMLButtonElement).click() })
    } else if (el.tagName === 'BUTTON') out.push(`button ${label(el)}`)
  }
  act(() => root.unmount())
  host.remove()
  return out
}

describe('toolbars', () => {
  it('image', async () => {
    expect(await layout('image', media('a.png', 1024, 768))).toMatchSnapshot('plain')
    expect(await layout('image', media('big.png', 5000, 300))).toMatchSnapshot('oversize')
    expect(await layout('image', media('p.png', 2048, 1024), { op: { type: 'panorama' } })).toMatchSnapshot('panorama')
  })

  it('video', async () => {
    expect(await layout('video', `${media('v.mp4', 1280, 720, 8)}&audio`)).toMatchSnapshot('with sound')
    expect(await layout('video', media('s.mp4', 1920, 1080, 3))).toMatchSnapshot('short and silent')
    expect(await layout('video', `${media('l.mp4', 1280, 720, 700)}&audio`)).toMatchSnapshot('long')
  })

  it('audio', async () => {
    expect(await layout('audio', media('a.flac'))).toMatchSnapshot('plain')
  })

  it('registers every tool mode', () => {
    expect(Object.keys(MODES).sort()).toEqual([
      'angles', 'annotate', 'audioSplit', 'breakdown', 'crop', 'element', 'erase', 'extend', 'inpaint', 'layers', 'matting', 'mockup', 'mood', 'motion', 'outpaint',
      'relight', 'removeObject', 'reshoot', 'rotate', 'saveVoice', 'sfx', 'speed', 'split', 'subjectModify', 'subjectReplace',
      'subtitleRegion', 'subtitleSmart', 'text', 'trim', 'trimVideo', 'videoCrop', 'videoSwitch',
    ])
  })
})
