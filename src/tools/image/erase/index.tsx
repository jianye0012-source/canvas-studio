import { t } from '../../../platform/i18n'
import { IconEraser } from '../../ui/icons'
import { block } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import { maskMode } from '../ui/maskMode'
import op from './op'

export default {
  op,
  entries: [{
    bar: 'image', slot: 'edit', order: 3, primary: true,
    item: (c) => ({ icon: <IconEraser />, label: t('mask.erase'), ...block(undefined), act: () => c.open('erase') }),
  }],
  modes: { erase: maskMode('erase') },
} satisfies ToolDef
