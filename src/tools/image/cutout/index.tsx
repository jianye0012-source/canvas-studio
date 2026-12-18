import { t } from '../../../platform/i18n'
import { IconCutout } from '../../ui/icons'
import { block, sizeLimit } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import op from './op'
import { label } from '../../../canvas/derive'

export default {
  op,
  entries: [{
    bar: 'image', slot: 'edit', order: 4, primary: true,
    item: (c) => ({
      icon: <IconCutout />, label: t('tools.cutout'),
      ...block(c.running.includes('cutout') ? t('parity.cutoutBusy') : sizeLimit(c.dims, { max: 4096 })),
      act: () => c.derive({ type: 'cutout' }, label('tools.cutout'), true),
    }),
  }],
} satisfies ToolDef
