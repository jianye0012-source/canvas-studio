import { t } from '../../../platform/i18n'
import type { ToolDef } from '../../ui/tools'
import { CropLayer, openCrop, VideoCropBar } from '../../image/ui/CropMode'
import op from './op'

export default {
  op,
  entries: [{
    bar: 'video', slot: 'breakdown', order: 2,
    item: (c) => ({ label: t('tb.video.crop'), disabled: !c.meta[0], act: () => openCrop(c.node.id, 'videoCrop', [c.meta[0], c.meta[1]]) }),
  }],
  modes: { videoCrop: { bar: VideoCropBar, layer: CropLayer } },
} satisfies ToolDef
