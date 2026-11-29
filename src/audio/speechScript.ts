import { ask } from '../platform/llm'

const DIRECTION = /台词[:：]|声线|嗓音|音色|语气|语速|气声|念白|voice|timbre|tone of|delivery/i
const MIN_LENGTH = 60

const SYSTEM = 'The user wrote directions for a voice actor. Reply with only the words that are spoken aloud, in their language, exactly as written in the directions ' +
  '(the line after a label such as "台词：" or the quoted words). Leave out every description of voice, mood, pace and parameters. ' +
  'When the directions contain no line to speak, write one short fitting line. Reply with the spoken words only, no quotes and no explanation.'

export const isDirection = (text: string) => text.length >= MIN_LENGTH && DIRECTION.test(text)

export async function spokenLine(text: string): Promise<string> {
  if (!isDirection(text)) return text
  const line = (await ask(text, SYSTEM)).trim()
  return line || text
}
