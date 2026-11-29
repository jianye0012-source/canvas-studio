import { describe, expect, it } from 'vitest'

import { node } from '../__tests__/graph'
import type { BotMessage } from './bot'
import { chatIds, editedIds, resultNodes } from './edited'

const msg = (role: 'user' | 'assistant', blocks: BotMessage['blocks']): BotMessage => ({ id: Math.random().toString(36), chat_id: 'c', role, blocks, status: 'done', created_at: 0 })
const call = (id: string, name: string, input: object, out: object, status = 'success') => [
  { type: 'tool_use', id, name: `mcp__comfyreel__${name}`, input },
  { type: 'tool_result', id, name, text: JSON.stringify(out), status },
]

describe('what a chat produced', () => {
  it('collects created, run and edited nodes and skips failed calls', () => {
    const m = msg('assistant', [
      ...call('1', 'add_node', { kind: 'image' }, { id: 'i-1' }),
      ...call('2', 'run_nodes', { ids: ['i-1', 'v-2'] }, { started: ['i-1', 'v-2'] }),
      ...call('3', 'update_node', { id: 't-3' }, {}),
      ...call('4', 'add_node', { kind: 'video' }, { id: 'v-9' }, 'error'),
      ...call('5', 'assemble_cut', { script: 's-1' }, { id: 'v-cut' }),
    ])
    expect(editedIds(m)).toEqual(['i-1', 'v-2', 't-3', 'v-cut'])
  })

  it('merges every assistant message once and keeps only nodes with a result', () => {
    const a = msg('assistant', call('1', 'add_node', {}, { id: 'i-a' }))
    const b = msg('assistant', [...call('2', 'add_node', {}, { id: 'i-a' }), ...call('3', 'add_node', {}, { id: 't-b' })])
    expect(chatIds([a, msg('user', []), b])).toEqual(['i-a', 't-b'])
    const image = { ...node('image', { outputs: ['/api/view?filename=a.png'] }), id: 'i-a' }
    const text = { ...node('text', { text: 'x' }), id: 't-b' }
    const empty = { ...node('video'), id: 'v-c' }
    expect(resultNodes(['i-a', 't-b', 'v-c', 'gone'], [image, text, empty]).map((n) => n.id)).toEqual(['i-a'])
  })
})
