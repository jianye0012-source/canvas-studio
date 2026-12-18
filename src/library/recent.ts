import { isMedia, upstream, type ReelNode } from '../canvas/store'
import { isBuiltin } from './builtinCast'
import { loadSubjects, saveSubjects, useLibrary, type Subject } from './library'

export const recentFirst = (list: Subject[]) => [...list].sort((a, b) => (b.used ?? b.created) - (a.used ?? a.created))

export const linkedCharacters = (node: ReelNode) => upstream(node.id).flatMap((u) => (isMedia(u) && u.data.subject?.kind === 'character' ? [u.data.subject.id] : []))

export async function markUsed(ids: string[]) {
  const own = [...new Set(ids)].filter((id) => !isBuiltin(id))
  if (!own.length) return
  if (own.some((id) => !useLibrary.getState().subjects.some((s) => s.id === id))) await loadSubjects()
  const used = Date.now()
  const hit = (s: Subject) => own.includes(s.id) && s.kind === 'character'
  const { subjects } = useLibrary.getState()
  if (subjects.some(hit)) await saveSubjects(subjects.map((s) => (hit(s) ? { ...s, used } : s)))
}
