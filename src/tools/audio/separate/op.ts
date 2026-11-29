import { mediaOp } from '../../../platform/gateway/tasks'
import { mediaTask } from '../../../generation/ops'
import { t } from '../../../platform/i18n'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps {
    separate: { type: 'separate'; stem: 'vocals' | 'instrumental' } | { type: 'separate'; stem: 'sfx' | 'residual'; sound: string }
  }
}

/**
 * Separation without a local separation model: voice and accompaniment are split by stereo position (voice sits in the centre),
 * which works on most mixed songs but is rough. A named sound effect is kept with the whole track and the request in its name.
 */
export default {
  type: 'separate',
  output: 'audio',
  needs: 'media',
  async build(op, inputs) {
    let src = inputs.audios[0]
    if (!src) src = (await mediaOp('video.extract-audio', { src: inputs.videos[0] }))[0]
    if (op.stem === 'sfx' || op.stem === 'residual') return mediaTask('audio.trim', { src, start: 0 })
    const [vocals, rest] = await mediaOp('audio.separate', { src })
    return mediaTask('audio.trim', { src: op.stem === 'vocals' ? vocals : rest, start: 0 })
  },
  agent: {
    name: 'separate_audio',
    params: (p) => (p.stem === 'sfx' || p.stem === 'residual'
      ? { type: 'separate', stem: p.stem, sound: String(p.sound ?? '').toLowerCase() }
      : { type: 'separate', stem: p.stem === 'instrumental' ? 'instrumental' : 'vocals' }),
    label: (op) => ('sound' in op ? t(op.stem === 'sfx' ? 'sfx.name' : 'sfx.rest', op.sound) : undefined),
  },
} satisfies OpDef<'separate'>
