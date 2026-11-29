import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sendMessage, useBot } from '../agent/bot'
import { blankSetting, buildRequest, useAgentMode, type Mode } from '../agent/modes'
import { usePrefs } from '../agent/prefs'
import { STT_PROMPT } from '../audio/transcribe'
import { SPLIT_SYSTEM } from '../audio/audioSplit'
import { soundQuery } from '../audio/sfx'
import { useReel, type NodeOf, type NodePatch } from '../canvas/store'
import { parseProfile } from '../charstudio/parse'
import { stageContext } from '../director3d/AgentComposer'
import { RULES as CAMERA_RULES } from '../director3d/aiCamera'
import { JSON_ONLY_SYSTEM, SCENE_ANALYSIS_PROMPT } from '../director3d/import/prompt'
import { attachedPrompt } from '../generation/attachment'
import type { Kind } from '../generation/models'
import { optimizeAll } from '../generation/batchOptimize'
import { planSystem } from '../generation/longVideo'
import { systemFor } from '../generation/ui/DirectorStyle'
import { TRANSLATE_SYSTEM } from '../generation/ui/PromptTools'
import { DESCRIBE } from '../library/ui/SubjectDialog'
import { ask, OPTIMIZE_SYSTEM, WRITER_SYSTEM } from '../platform/llm'
import { COMPOSE_SYSTEM } from '../script/compose'
import { askAbout, handoff, quoteToChat, storyboard } from '../script/screenplay'
import { scriptSystem } from '../script/script'
import { presetBrief, SCRIPT_PRESETS } from '../script/scriptPresets'
import { SYSTEM as SKILL_SYSTEM } from '../skills/ui/SkillOptimize'
import { editRequest } from '../timeline/AiEdit'
import { AI_MODES } from '../timeline/aiModes'
import { OCR_PROMPT } from '../tools/image/ui/TextPanel'
import { shotRequest } from '../tools/video/breakdown'
import { SYSTEM as SUBJECT_SYSTEM } from '../tools/video/ui/subjectName'
import { canvas, media, node } from './graph'

vi.mock('../platform/llm', async (load) => ({ ...(await load<typeof import('../platform/llm')>()), ask: vi.fn<() => Promise<string>>(async () => '') }))
vi.mock('../agent/bot', async (load) => ({ ...(await load<typeof import('../agent/bot')>()), sendMessage: vi.fn<() => Promise<object>>(async () => ({})) }))
vi.mock('../generation/jobs', async (load) => ({ ...(await load<typeof import('../generation/jobs')>()), run: vi.fn<() => Promise<void>>(async () => {}) }))

const asked = vi.mocked(ask)
const sent = vi.mocked(sendMessage)

const lastAsk = () => {
  const [prompt, system, images] = asked.mock.lastCall!
  return { prompt, system, images }
}

const fixed = <K extends Kind>(id: string, kind: K, data: NodePatch = {}) => ({ ...node(kind, data), id })

const SCREENPLAY = [
  '# Outline\nA courier crosses a flooded city.',
  '# Characters\n## Mia\nAge 20, red coat, short black hair.',
  '# Locations\n## Harbor\nNight, fog, sodium lamps.',
  '# Props\n## Lantern\nBrass, dented.',
  '# Episode 1: The Crossing\n## Scene 1: Harbor, night\nMIA: Hold the light.',
].join('\n\n')

beforeEach(() => {
  asked.mockReset()
  asked.mockResolvedValue('')
  sent.mockClear()
  useReel.setState({ nodes: [], edges: [] })
  useAgentMode.setState({ mode: 'omni', setter: null, adapt: null, attached: [], setterOpen: null, preset: null })
})

describe('system prompts', () => {
  it.each([
    ['writer', WRITER_SYSTEM],
    ['optimize', OPTIMIZE_SYSTEM],
    ['translate', TRANSLATE_SYSTEM],
    ['audio split', SPLIT_SYSTEM],
    ['subject describe', DESCRIBE],
    ['camera move', CAMERA_RULES],
    ['json only', JSON_ONLY_SYSTEM],
    ['scene import', SCENE_ANALYSIS_PROMPT],
    ['compose', COMPOSE_SYSTEM],
    ['skill optimize', SKILL_SYSTEM],
    ['subject name', SUBJECT_SYSTEM],
    ['ocr', OCR_PROMPT],
    ['transcribe', STT_PROMPT],
    ['storyboard', scriptSystem()],
    ['storyboard drama', scriptSystem('drama')],
    ['director style noir', systemFor('noir')],
    ['long video 4 x 60', planSystem(4, 60)],
    ['stage in 3D director', stageContext('d3-1')],
  ])('%s', (_, text) => {
    expect(text).toMatchSnapshot('system')
  })

  it.each(SCRIPT_PRESETS.map((p) => [p.id, p] as const))('script preset %s', (_, p) => {
    expect(presetBrief(p)).toMatchSnapshot('brief')
  })
})

describe('agent mode context', () => {
  const modes = (['omni', 'original', 'adapt', 'directing'] as Mode[]).flatMap((mode) => (['low', 'balanced', 'high'] as const).map((autonomy) => [mode, autonomy] as const))
  it.each(modes)('%s, %s autonomy', (mode, autonomy) => {
    usePrefs.setState({ autonomy })
    useAgentMode.setState({ mode })
    expect(buildRequest([]).context).toMatchSnapshot('context')
  })

  it('adds setter, adaptation, preset, nodes and files', () => {
    usePrefs.setState({ autonomy: 'balanced' })
    useAgentMode.setState({ mode: 'original', setter: { ...blankSetting(), customLook: 'noir' }, preset: 'drama' })
    const nodes = [{ id: 'n1', name: 'Hero', kind: 'node' as const, type: 'image' }, { id: 'f1', name: 'notes.txt', kind: 'file' as const, text: 'a story' }]
    expect(buildRequest(nodes).context).toMatchSnapshot('original')
    useAgentMode.setState({ mode: 'adapt', adapt: { direction: 1, episodes: 12 } })
    expect(buildRequest(nodes).context).toMatchSnapshot('adapt')
  })
})

describe('asked prompts', () => {
  it('sound name', async () => {
    asked.mockResolvedValue('dog barking')
    await soundQuery('狗在叫')
    expect(lastAsk()).toMatchSnapshot('ask')
  })

  it('character parse', async () => {
    asked.mockResolvedValue('{"generation_prompt": "a courier"}')
    await parseProfile('a courier in a red coat', '/api/view?filename=a.png')
    expect(lastAsk()).toMatchSnapshot('ask')
  })

  it('attachment', async () => {
    await attachedPrompt('make an ad', { kind: 'file', name: 'brief.pdf', text: 'A thermos that keeps tea hot.' })
    expect(lastAsk()).toMatchSnapshot('file')
    await attachedPrompt('make an ad', { kind: 'link', name: 'https://example.com/p' })
    expect(lastAsk()).toMatchSnapshot('link')
  })

  it('batch optimize', async () => {
    asked.mockResolvedValue('[]')
    await optimizeAll([fixed('img1', 'image', { prompt: 'a cat' })], OPTIMIZE_SYSTEM)
    expect(lastAsk()).toMatchSnapshot('ask')
  })

  it('video breakdown request', () => {
    expect(shotRequest([{ start: 0, end: 2.4 }, { start: 2.4, end: 6 }], ['storyboard', 'music'], 'Use the drama preset.')).toMatchSnapshot('two shots')
    expect(shotRequest([{ start: 0, end: 3 }], ['storyboard', 'camera', 'music', 'style'], '')).toMatchSnapshot('one shot')
  })
})

describe('agent requests', () => {
  it.each(AI_MODES.map((m) => [m.id] as const))('smart edit %s', (mode) => {
    const edit = canvas(fixed('edit1', 'video', { name: 'Cut' }), [
      fixed('clip1', 'video', { name: 'Take 1', outputs: [media('take1.mp4')] }),
      fixed('voice1', 'audio', { name: 'Voice', outputs: ['/api/view?filename=voice.flac'] }),
    ])
    expect(editRequest(edit, { mode, ratio: '9:16', duration: mode === 'interview' ? 0 : 45, resolution: '1080P' })).toMatchSnapshot('request')
  })

  it('screenplay selection, handoff and storyboard', async () => {
    const play = canvas(fixed('sp1', 'script', { name: 'Flood', text: SCREENPLAY }))
    await askAbout(play, 'Episode 1: The Crossing', 'MIA: Hold the light.', 'make it tense')
    expect(sent.mock.lastCall).toMatchSnapshot('selection')
    quoteToChat(play, 'Characters', 'Age 20, red coat.', 'older')
    expect(useAgentMode.getState().attached).toMatchSnapshot('attached')
    expect(useBot.getState().draft).toMatchSnapshot('draft')
    const calls = sent.mock.calls.length
    await handoff(play, 'character')
    // a handoff opens a new chat with the request ready in the composer; the user sends it
    expect(sent.mock.calls.length).toBe(calls)
    expect({ chat: useBot.getState().chatId, draft: useBot.getState().draft, attached: useAgentMode.getState().attached }).toMatchSnapshot('handoff')
    storyboard(play, 'Episode 1: The Crossing')
    const episode = useReel.getState().nodes.find((n) => n.type === 'script' && n.id !== 'sp1') as NodeOf<'script'>
    expect({ prompt: episode.data.prompt, cast: episode.data.cast }).toMatchSnapshot('episode')
  })
})
