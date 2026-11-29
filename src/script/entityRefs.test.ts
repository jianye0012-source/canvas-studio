import { describe, expect, it } from 'vitest'

import { backfill, dedupe, dialogueOf, mentions, parseLines, parseRefs, parseVideoRef, reconcile, refable, remapShot, spokenText } from './entityRefs'
import { blankShot, type Script } from './script'

const script = (): Script => ({
  title: 't',
  style: '',
  characters: [{ id: 'c1', name: '林小雨', description: '' }, { id: 'c2', name: 'Tom', description: '' }, { id: 'c3', name: 'Tom Lee', description: '' }],
  scenes: [{ id: 's1', name: '咖啡馆', description: '' }],
  props: [{ id: 'p1', name: '雨伞', description: '' }],
  shots: [blankShot(1)],
})

describe('refable', () => {
  it('needs two CJK characters or three ASCII characters', () => {
    expect(refable('雨')).toBe(false)
    expect(refable('雨伞')).toBe(true)
    expect(refable('Al')).toBe(false)
    expect(refable('Tom')).toBe(true)
  })
})

describe('dedupe', () => {
  it('drops repeated text and asset pairs only', () => {
    expect(dedupe([{ text: 'a', asset: '1' }, { text: 'a', asset: '1' }, { text: 'a', asset: '2' }])).toEqual([{ text: 'a', asset: '1' }, { text: 'a', asset: '2' }])
  })
})

describe('mentions', () => {
  it('finds @names with full and half width at signs', () => {
    expect(mentions(script(), '@林小雨 走进 ＠咖啡馆')).toEqual([{ text: '林小雨', asset: 'c1' }, { text: '咖啡馆', asset: 's1' }])
  })

  it('prefers the longest name over its prefix', () => {
    expect(mentions(script(), 'hi @Tom Lee')).toEqual([{ text: 'Tom Lee', asset: 'c3' }])
  })

  it('ignores an at sign glued to an ASCII word', () => {
    expect(mentions(script(), 'mail me@Tom')).toEqual([])
  })

  it('ignores names without an at sign', () => {
    expect(mentions(script(), '林小雨拿着雨伞')).toEqual([])
  })
})

describe('backfill', () => {
  it('matches Latin names and tails as whole words only', () => {
    const s = { ...script(), characters: [{ id: 'f', name: 'Father', description: '' }, { id: 'j', name: 'Mr Smith', description: '' }] }
    expect(backfill(s, 'They hold each other')).toEqual([])
    expect(backfill(s, 'Fatherhood suits him')).toEqual([])
    expect(backfill(s, 'Father waves at Smith.')).toEqual([{ text: 'Father', asset: 'f' }, { text: 'Smith', asset: 'j' }])
  })

  it('finds plain names in text order', () => {
    expect(backfill(script(), '雨伞在咖啡馆里')).toEqual([{ text: '雨伞', asset: 'p1' }, { text: '咖啡馆', asset: 's1' }])
  })

  it('matches a unique name suffix', () => {
    expect(backfill(script(), '小雨笑了')).toEqual([{ text: '小雨', asset: 'c1' }])
  })

  it('keeps existing refs that still appear and drops stale ones', () => {
    const refs = [{ text: '她', asset: 'c1' }, { text: '旧名', asset: 'c1' }, { text: '咖啡馆', asset: 'gone' }]
    expect(backfill(script(), '她在咖啡馆', refs)).toEqual([{ text: '她', asset: 'c1' }, { text: '咖啡馆', asset: 's1' }])
  })
})

describe('reconcile', () => {
  it('merges surviving refs with new mentions', () => {
    const before = [{ text: '她', asset: 'c1' }, { text: '它', asset: 'missing' }]
    expect(reconcile(script(), before, '她和它去 @咖啡馆')).toEqual([{ text: '她', asset: 'c1' }, { text: '咖啡馆', asset: 's1' }])
  })
})

describe('spokenText', () => {
  const lines = [{ text: ' 你好 ', speaker: 'c1', kind: 'speech' as const }, { text: '夜深了', kind: 'voiceover' as const }, { text: ' ', kind: 'speech' as const }]

  it('labels speakers and voice-over in Chinese', () => {
    expect(spokenText(script(), lines, true)).toEqual(['林小雨：你好', '[旁白]：夜深了'])
  })

  it('labels speakers and voice-over in English', () => {
    expect(spokenText(script(), [{ text: 'hi', speaker: 'c2', kind: 'voiceover' }], false)).toEqual(['[Voice-over·Tom]: hi'])
  })
})

describe('dialogueOf', () => {
  it('splits speech and voice-over', () => {
    expect(dialogueOf(script(), [{ text: '你好', speaker: 'c1', kind: 'speech' }, { text: '旁白', kind: 'voiceover' }, { text: '嗯', kind: 'speech' }])).toEqual({ dialogue: '林小雨：你好\n嗯', voiceover: '旁白' })
  })
})

describe('parseRefs', () => {
  it('reads asset_id and assetId and drops incomplete refs', () => {
    expect(parseRefs([{ text: ' Tom ', asset_id: 'c2' }, { text: 'x', assetId: 'c1' }, { text: '', asset_id: 'c1' }, null])).toEqual([{ text: 'Tom', asset: 'c2' }, { text: 'x', asset: 'c1' }])
  })

  it('returns undefined for non arrays', () => {
    expect(parseRefs('nope')).toBeUndefined()
  })
})

describe('parseLines', () => {
  it('normalizes kind, speaker and refs and drops empty lines', () => {
    expect(parseLines([{ text: 'a', character_ref: 'c1', kind: 'voiceover', entity_refs: [{ text: 'a', asset_id: 'c1' }] }, { text: 'b', kind: 'shout' }, { text: '  ' }])).toEqual([
      { text: 'a', speaker: 'c1', kind: 'voiceover', refs: [{ text: 'a', asset: 'c1' }] },
      { text: 'b', speaker: undefined, kind: 'speech', refs: undefined },
    ])
  })
})

describe('parseVideoRef', () => {
  it('reads nested and flat references', () => {
    expect(parseVideoRef({ video_reference: { start_time: '1.5', end_time: 3, reference_frame_image: 'a.png' } })).toEqual({ start: 1.5, end: 3, image: 'a.png' })
    expect(parseVideoRef({ start_time: 2, reference_frame_image: 'null' })).toEqual({ start: 2, end: 0, image: '' })
    expect(parseVideoRef({})).toBeUndefined()
  })
})

describe('remapShot', () => {
  it('rewrites asset ids in refs and speakers', () => {
    const shot = { ...blankShot(1), plotRefs: [{ text: 'a', asset: 'old' }], lines: [{ text: 'x', speaker: 'old', kind: 'speech' as const, refs: [{ text: 'x', asset: 'keep' }] }] }
    const out = remapShot(shot, new Map([['old', 'new']]))
    expect(out.plotRefs).toEqual([{ text: 'a', asset: 'new' }])
    expect(out.lines?.[0]).toMatchObject({ speaker: 'new', refs: [{ text: 'x', asset: 'keep' }] })
    expect(out.imageRefs).toBeUndefined()
  })
})
