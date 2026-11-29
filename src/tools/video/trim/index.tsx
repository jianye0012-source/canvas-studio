import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

const MAX_SECONDS = 600
const MAX_SIDE = 1080

export default {
  op,
  entries: [{
    bar: 'video', slot: 'breakdown', order: 1,
    item: (c) => {
      const [w, h, length] = c.meta
      return length > 0 && length <= MAX_SECONDS && Math.min(w, h) <= MAX_SIDE ? { label: t('tb.video.clip'), act: () => c.open('trimVideo') } : null
    },
  }],
  modes: { trimVideo: { panel: part(() => import('../ui/TrimPanel').then((m) => m.TrimVideoPanel)) } },
} satisfies ToolDef
