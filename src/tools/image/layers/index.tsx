import { t } from '../../../platform/i18n'
import { IconLayers } from '../../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{
    bar: 'image', slot: 'more', order: 1,
    item: (c) => ({ icon: <IconLayers size={16} />, label: t('tools.layers'), act: () => c.open('layers') }),
  }],
  modes: {
    layers: {
      top: null,
      panel: part(() => import('../ui/LayerSelect').then((m) => m.LayerSelectPanel)),
      layer: part(() => import('../ui/LayerSelect').then((m) => m.LayerSelectLayer)),
    },
  },
} satisfies ToolDef
