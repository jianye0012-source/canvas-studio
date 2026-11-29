import { t } from '../../../platform/i18n'
import { IconInpaint } from '../../ui/icons'
import { block } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import { maskMode } from '../ui/maskMode'
import op from './op'

export default {
  op,
  entries: [{
    bar: 'image', slot: 'edit', order: 2, primary: true,
    item: (c) => ({ icon: <IconInpaint />, label: t('mask.inpaint'), ...block(undefined), act: () => c.open('inpaint') }),
  }],
  modes: { inpaint: maskMode('inpaint') },
} satisfies ToolDef
