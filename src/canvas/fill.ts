import { useReel } from './store'
import type { Picked } from '../ui/files'

/** Puts a picked or dropped file into an empty node as its output. */
export const fillWith = (nodeId: string, file: Picked) => useReel.getState().patch(nodeId, { outputs: [file.url], current: 0, aspect: undefined })
