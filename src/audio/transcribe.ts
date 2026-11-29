import { mediaOp } from '../platform/gateway/tasks'
import { fill } from '../platform/prompt'
import { lang } from '../platform/i18n'
import { forInterface } from '../platform/simplified'
import transcribePrompt from '../agent/prompts/transcribe.md?raw'

export const STT_PROMPT = fill(transcribePrompt)

/** The words spoken in an audio file, written down by the speech recognition model of the channels; empty when nobody speaks. */
async function text(audio: string): Promise<string> {
  const { submitTask, waitTask } = await import('../platform/gateway/tasks')
  const task = await submitTask({ kind: 'transcribe', params: { audio, lang: lang === 'zh' ? 'zh' : undefined } })
  const done = await waitTask(task.id)
  // some recognisers write Chinese in Traditional characters: the Chinese interface shows Simplified
  return forInterface((done.text ?? '').trim(), lang)
}

export const transcribeAudio = (src: string) => text(src)

export const transcribeVideo = async (src: string) => text((await mediaOp('video.extract-audio', { src }))[0])

