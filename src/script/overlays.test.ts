import { afterEach, describe, expect, it } from 'vitest'

import { overlayOpen } from './overlays'

afterEach(() => document.body.replaceChildren())

describe('overlayOpen', () => {
  it('sees popovers, dialogs and the picture preview that Escape should close first', () => {
    expect(overlayOpen()).toBe(false)
    for (const name of ['cr-popover', 'cr-dialog-mask', 'cr-lightbox']) {
      const el = document.createElement('div')
      el.className = name
      document.body.append(el)
      expect(overlayOpen()).toBe(true)
      el.remove()
    }
  })
})
