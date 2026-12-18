import { t } from '../../../platform/i18n'
import { IconAnnotate } from '../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'

export default {
  entries: [{ bar: 'image', slot: 'marks', order: 0, vector: true, item: (c) => ({ icon: <IconAnnotate />, label: t('tb.annot.title'), act: () => c.open('annotate') }) }],
  modes: {
    annotate: {
      bar: part(() => import('../ui/Annotate').then((m) => m.AnnotateBar)),
      layer: part(() => import('../ui/Annotate').then((m) => m.AnnotateLayer)),
    },
  },
} satisfies ToolDef
