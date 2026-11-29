import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'

export default {
  entries: [{ bar: 'video', slot: 'breakdown', order: 0, item: (c) => ({ label: t('breakdown.title'), act: () => c.open('breakdown') }) }],
  modes: { breakdown: { panel: part(() => import('../ui/BreakdownPanel').then((m) => m.BreakdownPanel)) } },
} satisfies ToolDef
