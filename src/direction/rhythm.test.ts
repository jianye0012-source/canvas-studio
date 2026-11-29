import { describe, expect, it } from 'vitest'

import { RHYTHMS } from './catalog'
import { rhythmPrompt, rhythmShots } from './rhythm'

const rhythm = (id: string) => RHYTHMS.find((r) => r.id === id)!

describe('rhythm prompts', () => {
  it('fits the shot pattern into the clip and drops shots that would get too short', () => {
    expect(rhythmShots(rhythm('slow-build'), 5).map((s) => +s.toFixed(2))).toEqual([2.37, 1.58, 1.05])
    expect(rhythmShots(rhythm('montage'), 5)).toEqual([1.5, 1, 1.5, 1])
    expect(rhythmShots(rhythm('match-cut'), 5)).toEqual([2.5, 2.5])
    expect(rhythmShots(rhythm('fast-cut'), 5).length).toBe(7)
    for (const r of RHYTHMS) for (const s of [5, 10, 15]) {
      const shots = rhythmShots(r, s)
      expect(shots.reduce((a, b) => a + b, 0)).toBeCloseTo(s)
      expect(shots.length === 1 || Math.min(...shots) >= (r.min ?? 0.8)).toBe(true)
    }
  })

  it('names every shot with its time span and the cut points', () => {
    expect(rhythmPrompt('slow-build', 5)).toBe(
      'Editing: slow build: open on the longest, widest shot, then every following shot is closer and shorter, ending on a tight close-up. '
      + 'Cut this 5-second clip into 3 shots with hard cuts at 2.4, 3.9 s: shot 1 (0-2.4 s) wide shot of the whole scene; shot 2 (2.4-3.9 s) medium shot; shot 3 (3.9-5 s) tight close-up.',
    )
    expect(rhythmPrompt('shot-reverse', 10)).toMatch(/shot 1 \(0-.+\) over-the-shoulder close-up on the first person; shot 2 .+ reverse over-the-shoulder close-up on the second person;/)
  })

  it('keeps single takes as one shot and skips unknown ids', () => {
    expect(rhythmPrompt('one-take', 8)).toBe('Editing: one take: one continuous 8-second shot with no cuts; the camera moves through the action and reframes instead of cutting.')
    expect(rhythmPrompt('nope', 5)).toBe('')
    expect(rhythmPrompt(undefined, 5)).toBe('')
  })
})
