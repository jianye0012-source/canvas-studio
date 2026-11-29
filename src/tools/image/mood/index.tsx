import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'image', slot: 'portrait', order: 1, item: (c) => ({ label: t('pt.mood'), act: () => c.open('mood') }) }],
  modes: {
    mood: {
      top: part(() => import('../ui/MoodPanel').then((m) => m.MoodTop)),
      panel: part(() => import('../ui/MoodPanel').then((m) => m.MoodPanel)),
      layer: part(() => import('../ui/MoodPanel').then((m) => m.MoodLayer)),
    },
  },
} satisfies ToolDef
