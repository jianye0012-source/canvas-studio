import { beforeEach, describe, expect, it } from 'vitest'

import { ANGLE, CAMERA_ANGLES, CAMERA_TOKEN, camerasDeferred, cameraPrompt, CUSTOM, insertCamera, stripCameras, syncCameras, useCameraPresets, withCameras } from './cameraPresets'
import { CAMERA_PROMPTS } from './models'

beforeEach(() => useCameraPresets.setState({ custom: [{ id: 'abc', name: 'Orbit', prompt: 'slow orbit' }], favorites: [], loaded: true }))

describe('withCameras', () => {
  it('prepends camera prompts when the prompt has no tokens', async () => {
    expect(await withCameras('a cat', ['static'])).toBe(`${CAMERA_PROMPTS.static} a cat`)
  })

  it('leaves the prompt alone without cameras', async () => {
    expect(await withCameras('a cat', [])).toBe('a cat')
  })

  it('replaces numbered tokens in place and drops unknown numbers', async () => {
    expect(await withCameras('{{CameraPreset 2}}, then {{CameraPreset 1}} and {{CameraPreset 3}}', ['static', `${CUSTOM}abc`])).toBe(`slow orbit, then ${CAMERA_PROMPTS.static} and `)
  })

  it('resolves angle presets', async () => {
    expect(await cameraPrompt(`${ANGLE}level`)).toBe(CAMERA_ANGLES.level)
    expect(await cameraPrompt(`${ANGLE}nope`)).toBe('')
  })

  it('works on repeated calls despite the global regex', async () => {
    const prompt = 'x {{CameraPreset 1}}'
    CAMERA_TOKEN.lastIndex = 5
    expect(await withCameras(prompt, ['static'])).toBe(`x ${CAMERA_PROMPTS.static}`)
    expect(await withCameras(prompt, ['static'])).toBe(`x ${CAMERA_PROMPTS.static}`)
  })
})

describe('stripCameras', () => {
  it('removes every token and trims', () => {
    expect(stripCameras('{{CameraPreset 1}} walk {{CameraPreset 12}}')).toBe('walk')
  })
})

describe('syncCameras', () => {
  it('returns null when every camera is still referenced', () => {
    expect(syncCameras('{{CameraPreset 1}} {{CameraPreset 2}}', ['a', 'b'])).toBeNull()
  })

  it('drops unreferenced cameras and renumbers the rest', () => {
    expect(syncCameras('go {{CameraPreset 3}}', ['a', 'b', 'c'])).toEqual({ prompt: 'go {{CameraPreset 1}}', cameras: ['c'] })
  })
})

describe('insertCamera', () => {
  it('pads the token with spaces where needed and returns the caret', () => {
    const [text, caret] = insertCamera('ab', 1, 2)
    expect(text).toBe('a {{CameraPreset 2}} b')
    expect(text.slice(0, caret)).toBe('a {{CameraPreset 2}} ')
  })

  it('adds no padding at the edges', () => {
    expect(insertCamera('', 0, 1)).toEqual(['{{CameraPreset 1}}', 18])
  })
})

describe('camerasDeferred', () => {
  it('defers cameras for frames and keyframes modes', () => {
    expect(camerasDeferred('frames')).toBe(true)
    expect(camerasDeferred('keyframes')).toBe(true)
    expect(camerasDeferred('text')).toBe(false)
  })
})
