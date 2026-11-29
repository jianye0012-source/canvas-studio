import { t } from '../../../platform/i18n'
import { IconElement } from '../../ui/icons'
import type { ToolDef } from '../../ui/tools'
import { maskMode } from '../ui/maskMode'
import op from './op'

export default {
  op,
  entries: [{ bar: 'image', slot: 'more', order: 0, item: (c) => ({ icon: <IconElement />, label: t('tools.element'), act: () => c.open('element') }) }],
  modes: { element: maskMode('element') },
} satisfies ToolDef
