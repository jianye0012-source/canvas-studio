import { describe, expect, it } from 'vitest'

import { sameOrigin } from './url'

describe('sameOrigin', () => {
  it('matches only the same protocol, host and port', () => {
    expect(sameOrigin('http://127.0.0.1:8189/canvas?x=1', 'http://127.0.0.1:8189/')).toBe(true)
    expect(sameOrigin('http://127.0.0.1:8190/', 'http://127.0.0.1:8189/')).toBe(false)
    expect(sameOrigin('https://127.0.0.1:8189/', 'http://127.0.0.1:8189/')).toBe(false)
  })

  it('is not fooled by userinfo or a look-alike host', () => {
    expect(sameOrigin('http://127.0.0.1:8189@evil.example/', 'http://127.0.0.1:8189/')).toBe(false)
    expect(sameOrigin('http://127.0.0.1:8189.evil.example/', 'http://127.0.0.1:8189/')).toBe(false)
    expect(sameOrigin('javascript:alert(1)', 'http://127.0.0.1:8189/')).toBe(false)
    expect(sameOrigin('not a url', 'http://127.0.0.1:8189/')).toBe(false)
  })
})
