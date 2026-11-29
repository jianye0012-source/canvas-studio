import { afterEach, describe, expect, it, vi } from 'vitest'

import { AgentError, ask } from '../platform/llm'
import { agentFix, closeAgentSettings, openAgentSettings, useAgentSettings } from './agentSettings'

const reply = (status: number, body: object) => vi.mocked(fetch).mockResolvedValueOnce(Response.json(body, { status }))

const failure = (status: number, error: string) => {
  reply(status, { error })
  return ask('hi', 'sys').then(() => null, (e: unknown) => e)
}

describe('Agent settings open state', () => {
  afterEach(closeAgentSettings)

  it('opens and closes from anywhere', () => {
    expect(useAgentSettings.getState().open).toBe(false)
    openAgentSettings()
    expect(useAgentSettings.getState().open).toBe(true)
    closeAgentSettings()
    expect(useAgentSettings.getState().open).toBe(false)
  })

  it('offers an action that opens the dialog only for agent errors', () => {
    expect(agentFix(new Error('image too large'))).toBeUndefined()
    expect(agentFix('plain text')).toBeUndefined()
    const fix = agentFix(new AgentError('no agent is available; set one up in Agent settings'))
    expect(fix?.label).toBeTruthy()
    fix?.run()
    expect(useAgentSettings.getState().open).toBe(true)
  })
})

describe('ask() errors', () => {
  it('marks failures Agent settings can fix', async () => {
    expect(await failure(400, 'no agent is available; set one up in Agent settings')).toBeInstanceOf(AgentError)
    expect(await failure(400, 'Codex cannot read images; pick another default agent in Agent settings')).toBeInstanceOf(AgentError)
    expect(await failure(403, 'the ComfyReel Agent is off: turn on MCP and the Agent in Agent settings')).toBeInstanceOf(AgentError)
    expect(await failure(502, 'Claude Code: rate limited')).toBeInstanceOf(AgentError)
  })

  it('leaves other failures as plain errors', async () => {
    const e = await failure(400, 'image is too large')
    expect(e).toBeInstanceOf(Error)
    expect(e).not.toBeInstanceOf(AgentError)
    expect((e as Error).message).toBe('image is too large')
  })

  it('returns the reply text without think blocks', async () => {
    reply(200, { text: '<think>x</think> done ' })
    expect(await ask('hi', 'sys')).toBe('done')
  })
})
