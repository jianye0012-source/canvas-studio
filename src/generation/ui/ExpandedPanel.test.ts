import { describe, expect, it } from 'vitest'

import { fitPanel } from './ExpandedPanel'

describe('expanded panel size', () => {
  it('grows on both sides of the dragged edge and keeps to the limits', () => {
    expect(fitPanel('e', [800, 600], 50, 0, [1400, 900])).toEqual([900, 600])
    expect(fitPanel('nw', [800, 600], 50, 50, [1400, 900])).toEqual([700, 500])
    expect(fitPanel('se', [800, 600], 1000, 1000, [1400, 900])).toEqual([1400, 900])
    expect(fitPanel('w', [800, 600], 500, 0, [1400, 900])).toEqual([660, 600])
    expect(fitPanel('n', [800, 600], 0, 300, [1400, 900])).toEqual([800, 360])
  })
})
