import { t } from '../../../platform/i18n'
import { IconOutpaint } from '../../ui/icons'
import { block, sizeLimit } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import { openOutpaint, OutpaintBar, OutpaintLayer } from '../ui/Outpaint'
import op from './op'

export default {
  op,
  entries: [{
    bar: 'image', slot: 'edit', order: 1, primary: true,
    item: (c) => ({ icon: <IconOutpaint />, label: t('tools.outpaint'), ...block(sizeLimit(c.dims, { max: 8192, min: 256 })), act: () => openOutpaint(c.node.id, c.src) }),
  }],
  modes: { outpaint: { top: null, panel: OutpaintBar, layer: OutpaintLayer } },
} satisfies ToolDef
