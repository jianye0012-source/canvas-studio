import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

const MIN_SECONDS = 4

export default {
  op,
  entries: [{
    bar: 'video', slot: 'reshoot', order: 0,
    item: (c) => {
      const short = c.meta[2] > 0 && c.meta[2] < MIN_SECONDS
      return { label: t('tb.video.reshoot'), act: () => c.open('reshoot'), disabled: short, title: short ? t('tb.video.reshootShort') : undefined }
    },
  }],
  modes: { reshoot: { panel: part(() => import('../ui/ClipPanels').then((m) => m.ReshootPanel)) } },
} satisfies ToolDef
