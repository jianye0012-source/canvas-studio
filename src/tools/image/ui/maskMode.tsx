import type { MaskTool } from '../../mode'
import { part } from '../../ui/part'
import type { Mode } from '../../ui/tools'

export const maskMode = (tool: MaskTool): Mode => ({
  bar: part(() => import('./MaskBar').then(({ MaskBar }) => () => <MaskBar tool={tool} />)),
  panel: part(() => import('./MaskBar').then(({ MaskPanel }) => ({ node }) => <MaskPanel node={node} tool={tool} />)),
  layer: part(() => import('./MaskLayer').then(({ MaskLayer }) => ({ src }) => <MaskLayer src={src} tool={tool} />)),
})
