import { t } from '../platform/i18n'
import { HAN, type VideoMode } from './models'

export interface Shot { prompt: string; duration: number }

export const SHOTS_MAX = 6
export const SHOT_MIN = 1
export const SHOT_STEP = 0.5

const SHOT_MODES: VideoMode[] = ['text', 'image', 'reference', 'imageRef', 'videoRef', 'audioRef']

export const shotsAllowed = (mode: VideoMode) => SHOT_MODES.includes(mode)

export const shotsTotal = (shots: Shot[]) => shots.reduce((sum, s) => sum + s.duration, 0)

const filledShots =(shots: Shot[] | undefined) => (shots ?? []).filter((s) => s.prompt.trim())

export const activeShots = (shots: Shot[] | undefined, mode: VideoMode) => {
  const list = filledShots(shots)
  return shotsAllowed(mode) && list.length > 1 ? list : []
}

const sec = (v: number) => String(Math.round(v * 10) / 10)

export function shotPrompt(main: string, shots: Shot[]): string {
  const zh = HAN.test(shots.map((s) => s.prompt).join(''))
  let at = 0
  const lines = shots.map((s, i) => {
    const from = at
    at += s.duration
    return zh ? `镜头${i + 1}（${sec(from)}–${sec(at)} 秒）：${s.prompt.trim()}` : `Shot ${i + 1} (${sec(from)}–${sec(at)} s): ${s.prompt.trim()}`
  })
  const head = zh
    ? `整条视频共 ${shots.length} 个镜头，按下面的顺序和时间段拍，镜头之间硬切，每个镜头只占自己的时间段：`
    : `The video is ${shots.length} shots in this order, with a hard cut from each shot to the next; each shot fills exactly its own time range:`
  return [main.trim(), head, ...lines].filter(Boolean).join('\n')
}

export function shotsProblem(shots: Shot[], max: number): string | null {
  if (shots.length > SHOTS_MAX) return t('multishot.tooMany', SHOTS_MAX)
  const empty = shots.findIndex((s) => !s.prompt.trim())
  if (empty >= 0) return t('multishot.empty', empty + 1)
  const short = shots.findIndex((s) => !(s.duration >= SHOT_MIN))
  if (short >= 0) return t('multishot.short', short + 1, SHOT_MIN)
  const total = shotsTotal(shots)
  return total > max ? t('multishot.tooLong', sec(total), max) : null
}

export function parseShots(raw: unknown, max: number): Shot[] | undefined {
  if (raw === null || (Array.isArray(raw) && !raw.length)) return undefined
  if (!Array.isArray(raw)) throw new Error('shots must be a list of {prompt, duration}; null or [] turns multi-shot off')
  const shots = raw.map((s, i) => {
    if (!s || typeof s !== 'object' || typeof s.prompt !== 'string') throw new Error(`shot ${i + 1} needs a prompt string`)
    const duration = Number(s.duration)
    if (!Number.isFinite(duration)) throw new Error(`shot ${i + 1} needs a duration in seconds`)
    return { prompt: s.prompt, duration }
  })
  if (shots.length < 2) throw new Error('multi-shot needs at least 2 shots')
  const problem = shotsProblem(shots, max)
  if (problem) throw new Error(problem)
  return shots
}
