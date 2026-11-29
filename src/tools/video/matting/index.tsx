import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'video', slot: 'subject', order: 4, item: (c) => ({ label: t('media.matting'), act: () => c.open('matting') }) }],
  modes: { matting: { panel: part(() => import('../ui/MattingPanel').then((m) => m.MattingPanel)) } },
} satisfies ToolDef
