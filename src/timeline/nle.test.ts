import { describe, expect, it, vi } from 'vitest'

import type { NodeOf } from '../canvas/store'
import { emptyTimeline, type Clip, type Timeline } from './model'
import { jianyingEntries } from './jianying'
import { projectOf } from './nle'
import { premiereEntries, srtOf } from './premiere'

vi.mock('./sources', () => ({ sourceUrl: (id: string) => `/api/view?filename=${id}` }))

const clip = (over: Partial<Clip>): Clip => ({ id: over.sourceNodeId ?? 'c', sourceNodeId: 'x', type: 'video', zIndex: 0, startTime: 0, duration: 1, sourceOffset: 0, sourceDuration: 20, width: 1280, height: 720, ...over })

/** A 5.67 s cut of one clip with its own sound over a 15 s music track. */
function timeline(): Timeline {
  const tl = emptyTimeline()
  return { ...tl, clips: [clip({ id: 'v1', sourceNodeId: 'take.mp4', duration: 5.67 }), clip({ id: 'm1', sourceNodeId: 'music.flac', type: 'audio', zIndex: tl.videoTrackCount, duration: 15, sourceDuration: 15 })] }
}

const node = { id: 'edit', type: 'video', data: { name: 'Cut', settings: {} } } as unknown as NodeOf<'video'>

describe('NLE projects', () => {
  it('end where the picture ends, with the music trimmed to it and the clip sound on an audio track', () => {
    const p = projectOf(timeline(), node)
    expect(p.duration).toBeCloseTo(5.67)
    const music = p.audioItems.find((x) => x.clipId === 'm1')!
    expect(music.endTime).toBeCloseTo(5.67)
    expect(music.endPosition).toBeCloseTo(5.67)
    expect(p.audioItems.some((x) => x.clipId === 'v1' && x.embedded)).toBe(true)
  })

  it('carry the fades of the music into a Jianying draft and a Premiere project', () => {
    const tl = timeline()
    const p = projectOf({ ...tl, clips: [tl.clips[0], { ...tl.clips[1], fadeIn: 1, fadeOut: 2 }] }, node)
    const paths = new Map([...p.videoItems, ...p.audioItems].map((x) => [x.src, `Resources/${x.name}`]))
    const draft = JSON.parse(String(jianyingEntries(p, paths)[0].data))
    const [fade] = draft.materials.audio_fades
    expect(fade).toMatchObject({ fade_in_duration: 1e6, fade_out_duration: 2e6 })
    expect(draft.tracks.find((x: { type: string }) => x.type === 'audio').segments[0].extra_material_refs).toContain(fade.id)
    const xml = String(premiereEntries(p, paths)[0].data)
    expect([...xml.matchAll(/<when>(\d+)<\/when>\s*<value>([\d.]+)<\/value>/g)].map((m) => [Number(m[1]), Number(m[2])])).toEqual([[0, 0], [30, 1], [110, 1], [170, 0]])
  })

  it('give Premiere linear audio levels, one definition per file, an SRT and a Windows helper', () => {
    const p = { ...projectOf(timeline(), node), texts: [{ id: 't', startTime: 1, endTime: 2.5, text: 'Hello', track: 0, style: {} as never }] }
    const paths = new Map([...p.videoItems, ...p.audioItems].map((x) => [x.src, `Resources/${x.name}`]))
    const entries = premiereEntries(p, paths)
    const xml = String(entries.find((e) => e.path.endsWith('-premiere.xml'))!.data)
    const levels = [...xml.matchAll(/<parameterid>level<\/parameterid>[\s\S]*?<value>([^<]+)<\/value>/g)].map((m) => Number(m[1]))
    expect(levels.every((v) => v >= 0 && v <= 3.98109)).toBe(true)
    expect(levels).toContain(1)
    expect(xml.match(/<pathurl>[^<]*take\.mp4<\/pathurl>/g)).toHaveLength(1)
    expect(xml).toContain(`<duration>${Math.round(5.67 * p.fps)}</duration>`)
    expect(entries.map((e) => e.path)).toEqual(expect.arrayContaining(['prepare-premiere-xml.ps1', 'prepare-premiere-xml.bat', 'Cut.srt']))
    expect(srtOf(p)).toBe('1\n00:00:01,000 --> 00:00:02,500\nHello\n')
  })
})
