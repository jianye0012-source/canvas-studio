import { describe, expect, it } from 'vitest'

import { findAsset } from './entityRefs'
import { t } from '../platform/i18n'
import { blankShot, boundShot, clampDuration, isChinese, parseScript, scriptFrom, signature, scriptError, spokenLines, SHOT_MAX, SHOT_MIN } from './script'

const raw = (shot: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({ title: 'T', shots: [shot], ...extra })

describe('clampDuration', () => {
  it('rounds and clamps into the shot range', () => {
    expect(clampDuration(7.4)).toBe(7)
    expect(clampDuration(1)).toBe(SHOT_MIN)
    expect(clampDuration(99)).toBe(SHOT_MAX)
    expect(clampDuration(NaN)).toBe(SHOT_MIN)
  })
})

describe('scriptFrom', () => {
  it('reads the documented fields', () => {
    const s = scriptFrom(raw(
      { duration_seconds: '8', plot_description: 'p', shot_size: 'close up', camera_movement: 'pan', characters: ['c1'], image_prompt: 'img' },
      { visual_style: 'noir', characters: [{ id: 'c1', name: 'Ann' }] },
    ))
    expect(s.style).toBe('noir')
    expect(s.characters).toEqual([{ id: 'c1', name: 'Ann', description: '' }])
    expect(s.shots[0]).toMatchObject({ number: 1, duration: 8, plot: 'p', shotSize: 'close-up', camera: 'pan', characters: ['c1'], imagePrompt: 'img' })
  })

  it('accepts the nested legacy layout', () => {
    const s = scriptFrom({
      meta: { title: 'M', visual_style: 'v' },
      assets: { scenes: [{ name: 'Room' }] },
      shots: [{ plot: 'x', cinematics: { shot_size: 'wide', camera_movement: 'tilt' }, scene: { name: 'Room' } }],
    })
    expect([s.title, s.style]).toEqual(['M', 'v'])
    expect(s.scenes[0]).toMatchObject({ id: 's1', name: 'Room' })
    expect(s.shots[0]).toMatchObject({ shotSize: 'wide', camera: 'tilt', scenes: ['Room'], duration: SHOT_MIN })
  })

  it('throws without shots', () => {
    expect(() => scriptFrom({ shots: [] })).toThrow(t('script.noShots'))
  })

  it('maps shot sizes to Chinese labels for Chinese scripts', () => {
    const s = scriptFrom(raw({ plot_description: '她走进来', shot_size: 'extreme close-up' }))
    expect(s.shots[0].shotSize).toBe('大特写')
  })

  it('falls back to medium for unknown or empty sizes', () => {
    expect(scriptFrom(raw({ plot: 'a', shot_size: 'banana' })).shots[0].shotSize).toBe('medium')
    expect(scriptFrom(raw({ plot: 'a' })).shots[0].shotSize).toBe('medium')
  })

  it('builds dialogue from dialogue lines when missing', () => {
    const s = scriptFrom(raw({ plot: 'a', dialogue_lines: [{ text: 'Hi', character_ref: 'c1' }] }, { characters: [{ id: 'c1', name: 'Ann' }] }))
    expect(s.shots[0].dialogue).toBe('Ann: Hi')
  })

  it('marks shots with an image prompt as composed', () => {
    const s = scriptFrom(raw({ plot: 'a', image_prompt: 'x' }))
    expect(s.shots[0].composed).toBe(signature(s.shots[0]))
  })
})

describe('parseScript', () => {
  it('extracts the JSON object from surrounding text and keeps only cited assets', () => {
    const text = `Here:\n${JSON.stringify(raw({ plot: 'a', characters: ['c1'] }, { characters: [{ id: 'c1', name: 'Ann' }, { id: 'c2', name: 'Bob' }] }))}\nDone`
    expect(parseScript(text).characters.map((c) => c.id)).toEqual(['c1'])
  })

  it('points a cut-off reply to the episodes route', () => {
    const text = JSON.stringify(raw({ plot: 'a' }, { characters: [{ id: 'c1', name: 'Ann' }] }))
    expect(() => parseScript(text.slice(0, -20))).toThrow(t('script.tooLong'))
    expect(() => parseScript('{"shots": [}')).toThrow(SyntaxError)
  })
})

describe('scriptError', () => {
  it('rewords an output token limit error', () => {
    expect(scriptError(new Error("Claude Code: API Error: Claude's response exceeded the 32000 output token maximum."))).toBe(t('script.tooLong'))
    expect(scriptError(new Error('boom'))).toBe('boom')
  })
})

describe('signature', () => {
  it('changes with content and ignores prompts', () => {
    const a = blankShot(1)
    expect(signature(a)).toBe(signature({ ...a, imagePrompt: 'different' }))
    expect(signature(a)).not.toBe(signature({ ...a, plot: 'x' }))
  })
})

describe('isChinese', () => {
  it('looks at the title and plots', () => {
    expect(isChinese({ title: 'a', style: '', characters: [], scenes: [], shots: [{ ...blankShot(1), plot: '下雨' }] })).toBe(true)
    expect(isChinese({ title: 'a', style: '', characters: [], scenes: [], shots: [blankShot(1)] })).toBe(false)
  })
})

describe('findAsset', () => {
  it('finds by id or name across groups', () => {
    const s = scriptFrom(raw({ plot: 'a' }, { characters: [{ id: 'c1', name: 'Ann' }], props: [{ id: 'p1', name: 'Hat' }] }))
    expect(findAsset(s, 'p1')?.name).toBe('Hat')
    expect(findAsset(s, 'Ann')?.id).toBe('c1')
    expect(findAsset(s, 'zzz')).toBeUndefined()
  })
})

describe('spokenLines', () => {
  it('splits dialogue by speaker labels', () => {
    expect(spokenLines('Ann: Hello. Bob: Hi there')).toEqual([{ speaker: 'Ann', text: 'Hello.' }, { speaker: 'Bob', text: 'Hi there' }])
  })

  it('handles Chinese colons and parentheticals', () => {
    expect(spokenLines('小雨（低声）：别走')).toEqual([{ speaker: '小雨', text: '别走' }])
  })

  it('keeps a character sheet name joined by a middle dot', () => {
    expect(spokenLines('老邮差 · 头像：信到了。小雨：谢谢')).toEqual([{ speaker: '老邮差 · 头像', text: '信到了。' }, { speaker: '小雨', text: '谢谢' }])
    expect(spokenLines('Old Postman · Full body: Mail.')).toEqual([{ speaker: 'Old Postman · Full body', text: 'Mail.' }])
  })

  it('keeps unlabelled text with an empty speaker', () => {
    expect(spokenLines('just words')).toEqual([{ speaker: '', text: 'just words' }])
  })
})

describe('boundShot', () => {
  it('parses script bound references', () => {
    expect(boundShot('s-1:videoabc#2')).toEqual({ script: 's-1', kind: 'video', key: 'abc' })
    expect(boundShot('s-1:c1')).toBeNull()
  })
})
