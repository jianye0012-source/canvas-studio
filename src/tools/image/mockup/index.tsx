import { IconProduct } from '../../../generation/ui/icons'
import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'image', slot: 'edit', order: 8, item: (c) => ({ icon: <IconProduct size={16} />, label: t('mockup.title'), title: t('mockup.tip'), act: () => c.open('mockup') }) }],
  modes: { mockup: { panel: part(() => import('../ui/MockupPanel').then((m) => m.MockupPanel)) } },
} satisfies ToolDef
