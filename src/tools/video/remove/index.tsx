import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'video', slot: 'subject', order: 1, item: (c) => ({ label: t('tools.removeObject'), act: () => c.open('removeObject') }) }],
  modes: {
    removeObject: {
      panel: part(() => import('../ui/SubjectPanel').then(({ SubjectPanel }) => ({ node, src }) => <SubjectPanel node={node} src={src} mode="remove" />)),
      layer: part(() => import('../ui/SubjectMarks').then((m) => m.SubjectLayer)),
    },
  },
} satisfies ToolDef
