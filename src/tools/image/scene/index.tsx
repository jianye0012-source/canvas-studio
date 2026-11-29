import { GRID_SCENES } from '../../../generation/scenes'
import { IconFill } from '../../../generation/ui/icons'
import { t } from '../../../platform/i18n'
import type { Entry, ToolDef } from '../../ui/tools'
import op from './op'
import { label } from '../../../canvas/derive'

const grid = GRID_SCENES.map((s, i): Entry => ({ bar: 'image', slot: 'grid', order: i, item: (c) => ({ label: t(`scene.${s}`), act: () => c.derive({ type: 'scene', scene: s }, label(`scene.${s}`)) }) }))

export default {
  op,
  entries: [
    { bar: 'image', slot: 'portrait', order: 0, item: (c) => ({ label: t('pt.portrait'), act: () => c.derive({ type: 'scene', scene: 'portrait_texture_adjustment' }, label('pt.portrait')) }) },
    ...grid,
    {
      bar: 'image',
      slot: 'edit',
      order: 6,
      item: (c) => ({ icon: <IconFill size={16} />, label: t('scene.scene_completion'), act: () => c.derive({ type: 'scene', scene: 'scene_completion' }, label('fill.nodeName')) }),
    },
  ],
} satisfies ToolDef
