import { mediaOp, runTask } from '../platform/gateway/tasks'
import { speechGraph } from '../generation/generate'
import { cloneModel } from '../generation/models'
import { tasksOf } from '../generation/ops'
import { defaultSettings } from '../generation/settings'

/** A cleaner voice sample: noise reduction with ffmpeg. */
export async function cleanSample(src: string): Promise<string> {
  return (await mediaOp('audio.denoise', { src, strength: 0.6 }))[0]
}

/** A voice sample saved with a demo line read by the speech model (cloning where the model can, its closest voice where it cannot). */
export async function cloneSample(src: string, clean: boolean, line: string): Promise<{ audio: string; demo: string }> {
  const audio = clean ? await cleanSample(src) : src
  const built = await speechGraph(cloneModel(), line, defaultSettings('audio'), audio)
  const [demo] = await runTask(tasksOf(built)[0])
  return { audio, demo }
}
