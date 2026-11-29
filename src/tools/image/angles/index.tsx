import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { useTool } from '../../mode'
import { IconAngles } from '../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'image', slot: 'create', order: 1, item: (c) => ({ icon: <IconAngles />, label: t('tools.angles'), act: () => c.open('angles') }) }],
  modes: {
    angles: {
      panel: part(() => import('../ui/ImagePanels').then(({ AnglePanel }) => ({ node, src }) => (
        <AnglePanel src={src} onApply={(o) => { useTool.getState().close(); deriveOp(node, o, label('tools.angles'), 'image') }} />
      ))),
    },
  },
} satisfies ToolDef
