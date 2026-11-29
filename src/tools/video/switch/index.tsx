import { t } from '../../../platform/i18n'
import { block } from '../../ui/items'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import { noVace, vaceMissing } from '../vace'
import op from './op'

export default {
  op,
  entries: [{
    bar: 'video', slot: 'subject', order: 0,
    item: (c) => (vaceMissing() ? null : { label: t('vs.title'), act: () => c.open('videoSwitch'), ...block(noVace(c.meta[2])) }),
  }],
  modes: { videoSwitch: { panel: part(() => import('../ui/VideoSwitchPanel').then((m) => m.VideoSwitchPanel)) } },
} satisfies ToolDef
