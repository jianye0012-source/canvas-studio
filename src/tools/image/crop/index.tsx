import { t } from '../../../platform/i18n'
import { IconCrop } from '../../ui/icons'
import { block } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import { CropLayer, ImageCropBar, openCrop } from '../ui/CropMode'

export default {
  entries: [{
    bar: 'image', slot: 'edit', order: 5, primary: true, vector: true,
    item: (c) => ({ icon: <IconCrop />, label: t('tools.crop'), ...block(undefined), act: () => openCrop(c.node.id, 'crop', c.dims) }),
  }],
  modes: { crop: { bar: ImageCropBar, layer: CropLayer } },
} satisfies ToolDef
