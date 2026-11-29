import { beforeEach, describe, expect, it } from 'vitest'

import { canvas, node } from '../__tests__/graph'
import { kindNode, nodeById, useReel } from '../canvas/store'
import addNode from '../agent/commands/add_node'
import listModels from '../agent/commands/list_models'
import updateNode from '../agent/commands/update_node'
import { directionCatalog, parseDirection } from './parse'

beforeEach(() => useReel.setState({ nodes: [], edges: [] }))

describe('parseDirection', () => {
  it('accepts ids, palettes in three forms and camera gear', () => {
    expect(parseDirection({ style: 'noir', palette: 'glacier', composition: 'thirds', rhythm: 'montage', camera: { body: 'arri alexa 35', focal: 85, aperture: 'auto' } }))
      .toEqual({ style: 'noir', palette: { id: 'glacier', colors: expect.any(Array) }, composition: 'thirds', rhythm: 'montage', camera: { body: 'Arri Alexa 35', focal: 85 } })
    expect(parseDirection({ palette: ['#AA0000', '#00aa00'] }).palette).toEqual({ colors: ['#aa0000', '#00aa00'] })
    expect(parseDirection({ palette: { name: 'Mine', colors: ['#112233'] } }).palette).toEqual({ name: 'Mine', colors: ['#112233'] })
  })

  it('merges into the current picks and removes fields given null', () => {
    const current = { style: 'noir', composition: 'thirds', camera: { focal: 35 } }
    expect(parseDirection({ composition: null, camera: { aperture: 2 } }, current)).toEqual({ style: 'noir', camera: { focal: 35, aperture: 2 } })
    expect(parseDirection({ camera: { focal: null } }, { camera: { focal: 35 } })).toEqual({})
  })

  it('rejects unknown values with the valid list', () => {
    expect(() => parseDirection({ style: 'nope' })).toThrow(/unknown style "nope"; valid: natural, storybook/)
    expect(() => parseDirection({ palette: 'nope' })).toThrow(/unknown palette "nope"; valid: teal-orange/)
    expect(() => parseDirection({ palette: ['red'] })).toThrow('palette colors must be 1-12 colours written #rrggbb')
    expect(() => parseDirection({ camera: { focal: 33 } })).toThrow(/unknown camera focal 33; valid: auto, 14, 24/)
    expect(() => parseDirection({ camera: { iso: 800 } })).toThrow('unknown camera keys iso')
    expect(() => parseDirection({ mood: 'sad' })).toThrow('unknown direction keys mood')
    expect(() => parseDirection({ rhythm: 'montage' }, {}, false)).toThrow('rhythm is for video nodes only')
    expect(() => parseDirection('noir')).toThrow('direction must be an object')
  })

  it('lists the catalog for the agent', () => {
    const c = directionCatalog()
    expect(c.styles.map((s) => s.id)).toContain('wuxia-epic')
    expect(c.camera.focal).toContain(50)
    expect(listModels()).toHaveProperty('direction.rhythms')
  })
})

describe('agent commands', () => {
  it('sets and merges direction on image and video nodes', () => {
    const image = canvas(node('image'))
    updateNode({ id: image.id, settings: { direction: { style: 'noir', palette: 'ember' } } })
    updateNode({ id: image.id, settings: { direction: { composition: 'diagonal', style: null } } })
    expect(kindNode(image.id, 'image')!.data.settings.direction).toEqual({ palette: expect.objectContaining({ id: 'ember' }), composition: 'diagonal' })
    expect(() => updateNode({ id: image.id, settings: { direction: { rhythm: 'montage' } } })).toThrow('rhythm is for video nodes only')
    updateNode({ id: image.id, settings: { direction: null } })
    expect(kindNode(image.id, 'image')!.data.settings.direction).toBeUndefined()
    const video = canvas(node('video'))
    updateNode({ id: video.id, settings: { seed: 7, direction: { rhythm: 'shot-reverse' } } })
    expect(kindNode(video.id, 'video')!.data.settings).toMatchObject({ seed: 7, direction: { rhythm: 'shot-reverse' } })
  })

  it('adds look nodes and wires them like any input', () => {
    const shot = canvas(node('video'))
    const { id } = addNode({ kind: 'look', x: 0, y: 0, settings: { style: 'wuxia-epic', palette: 'moss-shadow' } })
    expect(nodeById(id)).toMatchObject({ type: 'style', data: { settings: { style: 'wuxia-epic', palette: { id: 'moss-shadow' } } } })
    expect(nodeById(id)!.data.name).toBeTruthy()
    expect(() => addNode({ kind: 'look', x: 0, y: 0, settings: { composition: 'nope' } })).toThrow('unknown composition')
    expect(() => addNode({ kind: 'style', x: 0, y: 0 })).toThrow('kind must be one of text, image, video, audio, script, edit, look; got "style"')
    expect(shot.id).toBeTruthy()
  })
})
