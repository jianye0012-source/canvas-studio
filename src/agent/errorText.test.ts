import { describe, expect, it, vi } from 'vitest'

import zh from '../locales/agent/zh.json'

vi.mock('../platform/i18n', () => ({ t: (key: string) => (zh as Record<string, string>)[key] ?? key }))

const { errorText, providerDetail } = await import('./bot')

describe('errorText', () => {
  it('renders a kit error code in the user language with its params', () => {
    expect(errorText('agent_no_images', { agent: 'Qwen Code' }, 'Qwen Code cannot take images')).toBe('Qwen Code 不能接收图片，请换一个智能体或移除引用。')
  })

  it('falls back to the English text without a code or for an unknown one', () => {
    expect(errorText(undefined, undefined, 'boom')).toBe('boom')
    expect(errorText('brand_new', {}, 'new English text')).toBe('new English text')
  })

  it('shows the provider detail by its code', () => {
    const p = { id: 'hermes', label: 'Hermes', available: false, version: '', detail: 'hermes was not found on PATH.', branch: false, attachments: true, models: [], detail_code: 'hermes_not_found' }
    expect(providerDetail(p)).toContain('找不到 Hermes')
    expect(providerDetail({ ...p, detail_code: undefined })).toBe('hermes was not found on PATH.')
  })
})
