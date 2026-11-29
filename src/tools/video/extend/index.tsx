import { t } from '../../../platform/i18n'
import { block } from '../../ui/items'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import { EXTEND_MIN } from '../videoEdit'
import op from './op'

export default {
  op,
  entries: [{
    bar: 'video', slot: 'reshoot', order: 1,
    item: (c) => ({ label: t('tb.video.extend'), act: () => c.open('extend'), ...block(c.meta[2] > 0 && c.meta[2] < EXTEND_MIN ? t('pav.extendShort', EXTEND_MIN) : undefined) }),
  }],
  modes: { extend: { panel: part(() => import('../ui/ClipPanels').then((m) => m.ExtendPanel)) } },
} satisfies ToolDef
