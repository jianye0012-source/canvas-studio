import { t } from '../../../platform/i18n'
import { IconText } from '../../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'image', slot: 'edit', order: 7, item: (c) => ({ icon: <IconText size={16} />, label: t('textEdit.button'), act: () => c.open('text'), sep: true }) }],
  modes: { text: { panel: part(() => import('../ui/TextPanel').then((m) => m.TextPanel)) } },
} satisfies ToolDef
