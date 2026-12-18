import { nodeOf, type Args } from '../command'

const PART = 6000

export default (args: Args) => {
  const n = nodeOf(args.id)
  const text = n.data.text ?? ''
  const offset = Math.min(text.length, Math.max(0, Math.floor(Number(args.offset) || 0)))
  const end = Math.min(text.length, offset + PART)
  return { id: n.id, name: n.data.name, length: text.length, offset, text: text.slice(offset, end), next_offset: end < text.length ? end : undefined }
}
