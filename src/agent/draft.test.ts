import { describe, expect, it } from 'vitest'

import { keepEdits } from './draft'

describe('keepEdits', () => {
  it('takes fresh server settings but keeps what the user already changed', () => {
    const fresh = { 'enable-mcp': true, 'bot-web-search': false, 'bot-local-llm-url': 'http://a/v1' }
    const draft = { 'enable-mcp': true, 'bot-web-search': true, 'bot-local-llm-url': '' }
    expect(keepEdits(fresh, draft, new Set(['bot-web-search']))).toEqual({ 'enable-mcp': true, 'bot-web-search': true, 'bot-local-llm-url': 'http://a/v1' })
  })

  it('is the fresh settings when nothing was edited', () => {
    const fresh: Record<string, unknown> = { 'enable-mcp': false }
    expect(keepEdits(fresh, {}, new Set())).toEqual(fresh)
  })
})
