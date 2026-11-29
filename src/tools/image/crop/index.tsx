import { t } from '../../../platform/i18n'
import { attempt } from '../../../ui/Toast'
import { IconCrop } from '../../ui/icons'
import { block } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import { cropBox } from '../transform'
import { CropEditor } from '../ui/CropEditor'

export default {
  entries: [{
    bar: 'image', slot: 'edit', order: 5, primary: true,
    item: (c) => ({
      icon: <IconCrop />, label: t('tools.crop'), ...block(undefined),
      act: () => c.show(<CropEditor src={c.src} onClose={() => c.show(null)} onApply={(box, focus) => { c.show(null); attempt(cropBox(c.node, c.src, box, focus)) }} />),
    }),
  }],
} satisfies ToolDef
