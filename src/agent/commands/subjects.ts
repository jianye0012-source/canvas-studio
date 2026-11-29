import { placeNode } from '../../canvas/placement'
import { currentOutput, useReel } from '../../canvas/store'
import { isBuiltin, loadCast, useCast } from '../../library/builtinCast'
import { addSubject, loadSubjects, subjectLink, useLibrary, type SubjectKind } from '../../library/library'
import { nodeOf, viewportCenter, type Args } from '../command'

export default async (args: Args) => {
  await Promise.all([loadSubjects(), loadCast()])
  const subjects = [...useLibrary.getState().subjects, ...useCast.getState().cast]
  if (args.action === 'list') {
    return {
      subjects: subjects.map((s) => ({ id: s.id, name: s.name, kind: s.kind, description: s.description, image: s.image, ...(isBuiltin(s.id) ? { builtin: true, read_only: true } : {}) })),
      note: 'builtin subjects ship with Canvas Studio: place them like any other, they cannot be changed',
    }
  }
  if (args.action === 'place') {
    const subject = subjects.find((s) => s.id === args.id || s.name === args.id)
    if (!subject) throw new Error(`no subject ${JSON.stringify(args.id)}; call subjects action=list`)
    const target = args.target ? nodeOf(args.target) : null
    const { addNode, link } = useReel.getState()
    const id = addNode('image', viewportCenter(), { outputs: [subject.image], name: subject.name, prompt: subject.description, subject: subjectLink(subject) })
    const n = useReel.getState().nodes.find((x) => x.id === id)!
    const at = placeNode(id, { at: target ? { x: target.position.x - (n.measured?.width ?? 350) - 120, y: target.position.y } : viewportCenter() })
    if (target) link(id, target.id)
    return { id, x: at.x, y: at.y }
  }
  if (args.action === 'save') {
    const node = nodeOf(args.id)
    const image = currentOutput(node)
    if (node.type !== 'image' || !image) throw new Error('save needs an image node with an output')
    const kind = (['character', 'scene', 'prop'].includes(args.kind) ? args.kind : 'character') as SubjectKind
    await addSubject({ name: String(args.name || node.data.name), kind, description: String(args.description || node.data.prompt), image })
    return { saved: args.name || node.data.name }
  }
  throw new Error('action must be list, place or save')
}
