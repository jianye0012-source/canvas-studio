import { afterEach, describe, expect, it, vi } from 'vitest'

const original = vi.mocked(fetch).getMockImplementation()

afterEach(() => {
  vi.mocked(fetch).mockImplementation(original!)
})

describe('sendMessage', () => {
  it('waits for the agent list when the first message goes out before it arrived', async () => {
    vi.resetModules()
    const posted: Record<string, unknown>[] = []
    vi.mocked(fetch).mockImplementation(async (input, init) => {
      const path = new URL(input instanceof Request ? input.url : input, location.origin).pathname
      const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
      if (path === '/api/comfyreel/bot/status') return Response.json({ enabled: true, user: 'u', providers: [{ id: 'local-llm', label: 'Local LLM', available: true }] })
      if (path === '/api/comfyreel/bot/chats') {
        posted.push(body)
        return Response.json({ chat: { id: 'c1', project: '', user: 'u', provider: body.provider } })
      }
      if (path.endsWith('/send')) return Response.json({ user_message: { id: 'm1', role: 'user', text: body.text } })
      return Response.json({})
    })
    const { sendMessage } = await import('./bot')
    const message = await sendMessage('hello', [])
    expect(posted[0]?.provider).toBe('local-llm')
    expect(message.id).toBe('m1')
  })
})
