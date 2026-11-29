import { focusOn } from '../../canvas/focus'
import { nodeOf, type Args } from '../command'

export default (args: Args) => {
  const ids = (args.ids ?? []).map((id: string) => nodeOf(id).id)
  focusOn(ids)
  return { focused: ids }
}
