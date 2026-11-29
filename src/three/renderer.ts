import * as THREE from 'three'

import { GpuUnavailableError, markUnavailable } from './gpu'

const CONTEXT_ERRORS = ['Error creating WebGL context.', 'Error creating WebGL context with your selected attributes.']

export function createRenderer(options: THREE.WebGLRendererParameters = {}): THREE.WebGLRenderer {
  try {
    return new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true, ...options })
  } catch (e) {
    if (e instanceof Error && CONTEXT_ERRORS.includes(e.message)) {
      markUnavailable()
      throw new GpuUnavailableError(e.message)
    }
    throw e
  }
}