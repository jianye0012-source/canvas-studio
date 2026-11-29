import { describe, expect, it } from 'vitest'

import { keyMove } from './panoramaKeys'

const view = { yaw: 180, pitch: 0, fov: 60 }

describe('keyMove', () => {
  it('pans and tilts with WASD and the arrow keys', () => {
    expect(keyMove(view, 'd', false, 28, 95)).toEqual({ yaw: 183, pitch: 0, fov: 60 })
    expect(keyMove(view, 'ArrowLeft', false, 28, 95)).toEqual({ yaw: 177, pitch: 0, fov: 60 })
    expect(keyMove(view, 'W', false, 28, 95)).toEqual({ yaw: 180, pitch: 3, fov: 60 })
  })

  it('pushes in and pulls out within the zoom range', () => {
    expect(keyMove(view, 'q', false, 28, 95)?.fov).toBe(57)
    expect(keyMove({ ...view, fov: 94 }, 'e', true, 28, 95)?.fov).toBe(95)
  })

  it('turns slower when zoomed in and faster with Shift', () => {
    expect(keyMove({ ...view, fov: 30 }, 'd', false, 28, 95)?.yaw).toBe(181.5)
    expect(keyMove(view, 'd', true, 28, 95)?.yaw).toBe(189)
  })

  it('stops at the poles and ignores other keys', () => {
    expect(keyMove({ ...view, pitch: 88 }, 'arrowup', false, 28, 95)?.pitch).toBe(89)
    expect(keyMove(view, 'x', false, 28, 95)).toBeNull()
  })
})
