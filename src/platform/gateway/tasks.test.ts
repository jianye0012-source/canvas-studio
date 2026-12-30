import { beforeEach, describe, expect, it } from 'vitest'

import { learnTask, pruneTasks, sameTask, TERMINAL_KEEP, useTasks, type TaskState } from './tasks'

const task = (id: string, status: TaskState['status'], extra: Partial<TaskState> = {}): TaskState => ({
  id, kind: 'media', status, progress: status === 'done' ? 1 : 0, outputs: [], ...extra,
})

beforeEach(() => useTasks.setState({}, true))

describe('task state memory', () => {
  it('keeps the newest finished tasks and drops the rest', () => {
    expect(pruneTasks(['a', 'b', 'c'], 2)).toEqual(['a'])
    expect(pruneTasks(['a'], 2)).toEqual([])
  })

  it('does not notify subscribers when a repeated report says the same thing', () => {
    let notified = 0
    const stop = useTasks.subscribe(() => notified++)
    try {
      learnTask(task('t1', 'running', { progress: 0.2 }))
      learnTask(task('t1', 'running', { progress: 0.2 }))
      expect(notified).toBe(1)
      learnTask(task('t1', 'running', { progress: 0.5 }))
      expect(notified).toBe(2)
    } finally {
      stop()
    }
  })

  it('forgets finished tasks beyond the cap, but never a running one', () => {
    learnTask(task('running', 'running'))
    for (let i = 0; i < TERMINAL_KEEP + 5; i++) learnTask(task(`done-${i}`, 'done'))
    const all = useTasks.getState()
    expect(all.running).toBeDefined()
    expect(Object.keys(all)).toHaveLength(TERMINAL_KEEP + 1)
    expect(all['done-0']).toBeUndefined()
    expect(all[`done-${TERMINAL_KEEP + 4}`]).toBeDefined()
  })

  it('compares the fields a progress report can change', () => {
    expect(sameTask(task('a', 'done'), task('a', 'done'))).toBe(true)
    expect(sameTask(task('a', 'done'), task('a', 'failed'))).toBe(false)
    expect(sameTask(task('a', 'running', { progress: 0.1 }), task('a', 'running', { progress: 0.2 }))).toBe(false)
    expect(sameTask(task('a', 'done', { outputs: ['/x'] }), task('a', 'done'))).toBe(false)
    expect(sameTask(undefined, task('a', 'done'))).toBe(false)
  })
})
