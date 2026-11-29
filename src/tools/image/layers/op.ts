import { splitLayers } from '../layerSplit'
import type { OpDef } from '../../ops'

declare module '../../ops' {
  interface ToolOps { layers: { type: 'layers'; count: number } }
}

export default {
  type: 'layers',
  output: 'image',
  needs: 'image',
  readsPrompt: true,
  build: (op, inputs, extra) => splitLayers({ source: inputs.images[0], count: op.count, extra, base: inputs.names.image[0] ?? '' }),
  agent: { name: 'layers', params: (p) => ({ type: 'layers', count: Math.min(4, Math.max(2, Number(p.count) || 2)) }) },
} satisfies OpDef<'layers'>
