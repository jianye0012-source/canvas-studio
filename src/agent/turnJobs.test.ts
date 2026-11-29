import { beforeEach, describe, expect, it, vi } from 'vitest'

import { useReel, type ReelNode } from '../canvas/store'
import { cancel } from '../generation/jobs'
import { cancelTurnJobs, forgetTurn, noteTurnCommand } from './turnJobs'

vi.mock('../generation/jobs', () => ({ cancel: vi.fn<() => Promise<void>>(async () => {}) }))

const node = (id: string, started?: number) => ({ id, type: 'image', position: { x: 0, y: 0 }, data: { name: id, job: started === undefined ? null : { id: `p-${id}`, started, result: '' } } }) as unknown as ReelNode

describe('turn jobs', () => {
  beforeEach(() => vi.mocked(cancel).mockClear())

  it('cancels only the jobs a stopped turn started on the nodes its commands named', () => {
    useReel.setState({ nodes: [node('a'), node('b'), node('c', 50)] })
    noteTurnCommand('chat1', 100, { ids: ['a'] }, { nodes: [{ id: 'b' }] })
    noteTurnCommand('chat2', 100, { id: 'c' }, {})
    useReel.setState({ nodes: [node('a', 120), node('b', 130), node('c', 50)] })
    expect(cancelTurnJobs('chat1')).toEqual(['a', 'b'])
    expect(cancelTurnJobs('chat2')).toEqual([])
    expect(vi.mocked(cancel).mock.calls.map(([id]) => id)).toEqual(['a', 'b'])
  })

  it('leaves the jobs of a turn that finished', () => {
    useReel.setState({ nodes: [node('a', 120)] })
    noteTurnCommand('chat3', 100, { ids: ['a'] }, {})
    forgetTurn('chat3')
    expect(cancelTurnJobs('chat3')).toEqual([])
  })
})
