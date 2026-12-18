const VOICE = /音色|声线|嗓音|语气|口音|\b(?:voices?|timbres?|accents?)\b/i
const TRACK = /对口型|口型|唱|音乐|配乐|音轨|节奏|踩点|卡点|根据音频|伴奏|\b(?:lips?|lip.?sync\w*|sings?|singing|sang|bgm|soundtracks?)\b/i
const PERFORMED = /对口型|演唱|唱歌|\blip.?sync/i
const SPAN = 28

export const SOUNDTRACK = 'the soundtrack'

export function soundtrackIndex(prompt: string, names: string[]): number {
  let named = false
  for (const [i, name] of names.entries()) {
    const mention = `@${name}`
    for (let at = prompt.indexOf(mention); at >= 0; at = prompt.indexOf(mention, at + 1)) {
      named = true
      const around = prompt.slice(Math.max(0, at - SPAN), at + mention.length + SPAN)
      if (TRACK.test(around) && !VOICE.test(around)) return i
    }
  }
  return !named && names.length > 0 && PERFORMED.test(prompt) ? 0 : -1
}

export const KEEP ='The audio track is fixed and is the soundtrack of the video: the performance, lips and rhythm follow it exactly.'
