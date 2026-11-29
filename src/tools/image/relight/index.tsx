import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { useTool } from '../../mode'
import { IconLight } from '../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'image', slot: 'create', order: 2, item: (c) => ({ icon: <IconLight />, label: t('tools.relight'), act: () => c.open('relight') }) }],
  modes: {
    relight: {
      panel: part(() => import('../ui/LightPanel').then(({ LightPanel }) => ({ node, src }) => (
        <LightPanel src={src} onApply={(o) => { useTool.getState().close(); deriveOp(node, o, label('tools.relight'), 'image') }} />
      ))),
    },
  },
} satisfies ToolDef
