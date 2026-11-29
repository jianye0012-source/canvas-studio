import type { ProtocolId } from './types'

/**
 * The canvas names speakers by ComfyReel's ids (language + gender + name, e.g. zf_xiaoxiao is a Chinese female voice).
 * Each speech provider has its own voices: a speaker id becomes the closest voice of the provider; any other value is
 * taken as the provider's own voice id.
 */
const SPEAKERS: Record<string, { lang: 'zh' | 'en' | 'gb' | 'ja'; gender: 'f' | 'm'; n: number }> = {
  zf_xiaoxiao: { lang: 'zh', gender: 'f', n: 0 }, zf_xiaobei: { lang: 'zh', gender: 'f', n: 1 }, zf_xiaoyi: { lang: 'zh', gender: 'f', n: 2 },
  zm_yunxi: { lang: 'zh', gender: 'm', n: 0 }, zm_yunjian: { lang: 'zh', gender: 'm', n: 1 }, zm_yunyang: { lang: 'zh', gender: 'm', n: 2 },
  af_heart: { lang: 'en', gender: 'f', n: 0 }, af_bella: { lang: 'en', gender: 'f', n: 1 }, am_adam: { lang: 'en', gender: 'm', n: 0 }, am_michael: { lang: 'en', gender: 'm', n: 1 },
  bf_emma: { lang: 'gb', gender: 'f', n: 0 }, bm_george: { lang: 'gb', gender: 'm', n: 0 }, jf_alpha: { lang: 'ja', gender: 'f', n: 0 }, jm_kumo: { lang: 'ja', gender: 'm', n: 0 },
}

type Table = Record<string, Record<'f' | 'm', string[]>>

const VOICES: Partial<Record<ProtocolId, Table>> = {
  openai: { zh: { f: ['nova', 'shimmer', 'coral'], m: ['onyx', 'echo', 'ash'] }, en: { f: ['nova', 'shimmer'], m: ['echo', 'onyx'] }, gb: { f: ['fable'], m: ['fable'] }, ja: { f: ['nova'], m: ['onyx'] } },
  minimax: {
    zh: { f: ['female-shaonv', 'female-yujie', 'female-tianmei'], m: ['male-qn-qingse', 'male-qn-jingying', 'presenter_male'] },
    en: { f: ['English_Graceful_Lady', 'English_radiant_girl'], m: ['English_Trustworthy_Man', 'English_Gentle-voiced_man'] },
    gb: { f: ['English_Graceful_Lady'], m: ['English_Trustworthy_Man'] },
    ja: { f: ['Japanese_KindLady'], m: ['Japanese_IntellectualSenior'] },
  },
  dashscope: { zh: { f: ['Cherry', 'Serena', 'Chelsie'], m: ['Ethan', 'Dylan', 'Ethan'] }, en: { f: ['Cherry', 'Serena'], m: ['Ethan', 'Ethan'] }, gb: { f: ['Serena'], m: ['Ethan'] }, ja: { f: ['Cherry'], m: ['Ethan'] } },
  gemini: { zh: { f: ['Kore', 'Leda', 'Aoede'], m: ['Puck', 'Charon', 'Orus'] }, en: { f: ['Kore', 'Aoede'], m: ['Puck', 'Charon'] }, gb: { f: ['Leda'], m: ['Fenrir'] }, ja: { f: ['Zephyr'], m: ['Orus'] } },
}

export function providerVoice(protocol: ProtocolId, voice: string | undefined): string | undefined {
  if (!voice) return undefined
  const s = SPEAKERS[voice]
  const table = VOICES[protocol]
  if (!s || !table) return s ? undefined : voice
  const list = table[s.lang]?.[s.gender] ?? table.zh[s.gender]
  return list[s.n % list.length]
}
