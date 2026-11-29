import { describe, expect, it } from 'vitest'

import { markInterim, type BotBlock, type BotMessage } from '../bot'
import { items, textOf } from './AgentMessages'

const message = (blocks: BotBlock[]): BotMessage => ({ id: 'm', chat_id: 'c', role: 'assistant', blocks, status: 'done', created_at: 0 })
const results = (m: BotMessage) => new Map(m.blocks.filter((b) => b.type === 'tool_result').map((b) => [b.id, b]))

describe('interim notes', () => {
  it('marks the text since the last tool step', () => {
    const m = markInterim(message([
      { type: 'text', text: 'old' }, { type: 'tool_result', id: 't0' }, { type: 'text', text: 'Portrait looks good; ' },
      { type: 'thinking', text: 'hm' }, { type: 'text', text: 'run cutout.' },
    ]))
    expect(m.blocks.map((b) => b.interim ?? false)).toEqual([false, false, true, false, true])
  })

  it('folds notes into the tool steps and keeps the reply as text', () => {
    const m = message([
      { type: 'text', text: 'Portrait looks good; run cutout.', interim: true },
      { type: 'tool_use', name: 'mcp__comfyreel__apply_tool', id: 't1', input: {} },
      { type: 'tool_result', name: 'mcp__comfyreel__apply_tool', id: 't1', status: 'success' },
      { type: 'text', text: 'Now upscale.', interim: true },
      { type: 'tool_use', name: 'mcp__comfyreel__apply_tool', id: 't2', input: {} },
      { type: 'tool_result', name: 'mcp__comfyreel__apply_tool', id: 't2', status: 'success' },
      { type: 'text', text: '抠图和放大都完成了。' },
    ])
    const out = items(m, results(m))
    expect(out).toHaveLength(2)
    expect('steps' in out[0] && out[0].steps.map((s) => ('note' in s ? s.note : s.use.id))).toEqual(['Portrait looks good; run cutout.', 't1', 'Now upscale.', 't2'])
    expect('block' in out[1] && out[1].block.text).toBe('抠图和放大都完成了。')
    expect(textOf(m)).toBe('抠图和放大都完成了。')
  })

  it('keeps a note before a card in its own folded group', () => {
    const m = message([{ type: 'text', text: 'Asking.', interim: true }, { type: 'ask', ask_id: 'a1' }])
    const out = items(m, results(m))
    expect(out.map((i) => ('steps' in i ? 'steps' : i.block.type))).toEqual(['steps', 'ask'])
  })
})

describe('stop and the queue', () => {
  it('remembers held messages until they are sent or deleted', async () => {
    const { handleBotEvent, useBot } = await import('../bot')
    handleBotEvent({ event: 'queue_held', chat_id: 'c', message_ids: ['q1', 'q2'] } as never)
    expect(useBot.getState().held).toEqual(['q1', 'q2'])
    handleBotEvent({ event: 'messages_deleted', chat_id: 'c', message_ids: ['q1'] } as never)
    handleBotEvent({ event: 'turn_start', chat_id: 'c', user_message: { id: 'q2' }, assistant_message: { id: 'a' } } as never)
    expect(useBot.getState().held).toEqual([])
  })
})
