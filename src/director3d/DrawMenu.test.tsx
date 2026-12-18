import { act } from 'react'
import { createRoot } from 'react-dom/client'
import * as THREE from 'three'
import { describe, expect, it } from 'vitest'

import { t } from '../platform/i18n'
import { compile } from './agent/compile'
import { validate } from './agent/validate'
import { DrawMenu } from './DrawMenu'
import type { DirectorEngine } from './engine'
import { newComposition, type Composition } from './model'
import { PathSketch } from './PathSketch'
import { useDirector } from './store'
import { useTimeline } from './timelineState'
import { setKey } from './trackEdit'

const scene = (): Composition => compile(validate({ commands: [{ op: 'add_character', ref: 'hero', at: { x: 0, z: 0 } }] }), newComposition('Main'), {}).composition

async function menu(c: Composition, target = c.characters[0].id) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  useDirector.getState().open('n1', c)
  const host = document.createElement('div')
  document.body.append(host)
  const root = createRoot(host)
  const draw = () => root.render(<DrawMenu targetId={target} composition={useDirector.getState().composition!} commit={useDirector.getState().commit} />)
  await act(async () => draw())
  return { host, button: host.querySelector('.d3t-draw') as HTMLButtonElement, redraw: () => act(async () => draw()), unmount: () => act(async () => root.unmount()) }
}

const tool = (label: string) => [...document.querySelectorAll('.d3t-menu button')].find((b) => b.textContent === label) as HTMLButtonElement

describe('DrawMenu', () => {
  it('marks a track that already moves by a path or position keys', async () => {
    const c = scene()
    const id = c.characters[0].id
    expect((await menu(c)).button.classList.contains('is-bound')).toBe(false)
    const keyed = setKey(c, id, ['position'], 1, 'Camera')
    expect((await menu(keyed)).button.classList.contains('is-bound')).toBe(true)
  })

  it('names a preset after its shape with a number and pauses playback to draw', async () => {
    const m = await menu(scene())
    await act(async () => m.button.click())
    await act(async () => tool(t('d3t.draw.ring')).click())
    const ring = useDirector.getState().composition!.animation.motionPaths[0]
    expect(ring.name).toBe(t('d3t.pathNumbered', t('d3t.draw.ring'), 1))
    expect(useTimeline.getState().picked).toEqual({ kind: 'path', pathId: ring.id, editing: true })
    expect([useDirector.getState().tab, useDirector.getState().selected]).toEqual(['motion', [useDirector.getState().composition!.characters[0].id]])
    useTimeline.getState().set({ playing: true, picked: { kind: 'key', trackId: 'x', prop: null, time: 0 } })
    await m.redraw()
    await act(async () => m.button.click())
    await act(async () => tool(t('d3t.draw.pen')).click())
    const s = useTimeline.getState()
    expect([s.playing, s.picked, s.drawing?.tool]).toEqual([false, null, 'pen'])
    await m.unmount()
    useTimeline.getState().set({ drawing: null })
  })

  it('draws nothing for a camera other than the main camera, as the original', async () => {
    const c = compile(validate({ commands: [{ op: 'add_camera', ref: 'side', shot_size: 'full', side: 'left' }] }), scene(), {}).composition
    const m = await menu(c, c.cameras[1].id)
    for (const label of [t('d3t.draw.ring'), t('d3t.draw.pen')]) {
      await act(async () => m.button.click())
      await act(async () => tool(label).click())
    }
    expect([useDirector.getState().composition!.animation.motionPaths, useTimeline.getState().drawing]).toEqual([[], null])
    await m.unmount()
  })
})

describe('PathSketch', () => {
  it('turns the transform gizmo off while drawing', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const c = scene()
    const engine = {
      canvas: document.createElement('canvas'),
      invalidate: () => {},
      root: new THREE.Group(),
      gizmo: { controls: { enabled: true } },
      controls: { enabled: true },
      pointer: { groundPoint: () => null },
    } as unknown as DirectorEngine
    const root = createRoot(document.createElement('div'))
    await act(async () => root.render(<PathSketch engine={engine} drawing={{ targetId: c.characters[0].id, tool: 'pen' }} composition={c} commit={() => {}} />))
    expect(engine.gizmo.controls.enabled).toBe(false)
    await act(async () => root.unmount())
    expect(engine.gizmo.controls.enabled).toBe(true)
  })

  it('turns pen clicks into a curve and picks the new path', async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
    const c = scene()
    const hero = c.characters[0].id
    useDirector.getState().open('n1', c)
    const spots = [{ x: 2, y: 0, z: 2 }, { x: 4, y: 0, z: 0 }]
    const canvas = Object.assign(document.createElement('canvas'), { setPointerCapture: () => {} })
    const engine = {
      canvas, invalidate: () => {}, root: new THREE.Group(), gizmo: { controls: { enabled: true } }, controls: { enabled: true }, pointer: { groundPoint: () => spots.shift() },
    } as unknown as DirectorEngine
    const root = createRoot(document.createElement('div'))
    await act(async () => root.render(<PathSketch engine={engine} drawing={{ targetId: hero, tool: 'pen' }} composition={c} commit={useDirector.getState().commit} />))
    for (let i = 0; i < 2; i++) {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0 }))
      canvas.dispatchEvent(new PointerEvent('pointerup'))
    }
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })) })
    const path = useDirector.getState().composition!.animation.motionPaths[0]
    expect(path.bezierPoints![1]).toMatchObject({ in: { x: 2 - 4 / 6 }, handleMode: 'asymmetric' })
    expect([useTimeline.getState().picked, useDirector.getState().tab]).toEqual([{ kind: 'path', pathId: path.id, editing: true }, 'motion'])
    await act(async () => root.unmount())
  })
})
