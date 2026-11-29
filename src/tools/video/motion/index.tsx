import { t } from '../../../platform/i18n'
import { block } from '../../ui/items'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

const MAX_SECONDS = 180

export default {
  op,
  entries: [{
    bar: 'video', slot: 'breakdown', order: 3,
    item: (c) => ({ label: t('vt.motion'), act: () => c.open('motion'), ...block(c.meta[2] > MAX_SECONDS ? t('pav.motionTooLong', MAX_SECONDS / 60) : undefined) }),
  }],
  modes: { motion: { panel: part(() => import('../ui/VideoEditPanels').then((m) => m.MotionPanel)) } },
} satisfies ToolDef
