import { describe, expect, it } from 'vitest'

import { shownHeight } from './export'

describe('shownHeight', () => {
  it('follows the largest allowed height until the user picks one', () => {
    expect(shownHeight([480, 720, 1080], null)).toBe(1080)
    expect(shownHeight([480], null)).toBe(480)
  })

  it('drops a pick that the loaded clips no longer allow', () => {
    expect(shownHeight([480, 720], 720)).toBe(720)
    expect(shownHeight([480], 1080)).toBe(480)
  })
})
