import { kindOf, parse, pending, setSection } from './screenplay'
import { kindNode, nodeById, useReel, type NodeOf } from '../canvas/store'

type Args = Record<string, any>

function screenplayNode(id: unknown): NodeOf<'script'> {
  const node = kindNode(String(id), 'script')
  if (node?.data.script) throw new Error(`${JSON.stringify(id)} is a storyboard script node with a shot table: read it with read_script`)
  if (!node) throw new Error(`${JSON.stringify(id)} is not a screenplay script node`)
  return node
}

export function readScreenplay(args: Args) {
  const node = screenplayNode(args.id)
  const list = parse(node.data.text)
  if (args.section == null) {
    const review = new Set(pending(node).map((c) => c.name))
    return { name: node.data.name, sections: list.map((s) => ({ section: s.name, kind: kindOf(s.name), chars: s.body.length, unreviewed: review.has(s.name) || undefined })) }
  }
  const section = list.find((s) => s.name === String(args.section))
  if (!section) throw new Error(`no section ${JSON.stringify(args.section)}; sections: ${list.map((s) => s.name).join(', ')}`)
  return { section: section.name, kind: kindOf(section.name), text: section.body }
}

export function writeScreenplay(args: Args) {
  const node = screenplayNode(args.id)
  const name = String(args.section ?? '').trim()
  if (!name) throw new Error('section needs a name')
  const body = String(args.text ?? '').replace(/^#\s+(.*)\n?/, (line, heading) => (heading.trim() === name ? '' : line))
  if (/^#\s/m.test(body)) throw new Error('text is one section body: use ## or deeper headings inside it, and one write_screenplay call per "# " section')
  const after = args.after == null ? undefined : String(args.after)
  const names = parse(node.data.text).map((s) => s.name)
  if (after !== undefined && !names.includes(after)) throw new Error(`no section ${JSON.stringify(after)} to put it after; sections: ${names.join(', ')}`)
  const base = node.data.accepted ?? node.data.text
  const existed = [base, node.data.text].some((doc) => parse(doc).some((s) => s.name === name))
  useReel.getState().patch(node.id, { text: setSection(node.data.text, name, body, after), accepted: existed ? base : setSection(base, name, body, after) })
  return { section: name, kind: kindOf(name), status: existed ? 'replaced' : 'added', sections: parse(nodeById(node.id)!.data.text).map((s) => s.name) }
}
