import { t } from '../../../platform/i18n'
import type { ToolDef } from '../../ui/tools'
import { CropEditor } from '../../image/ui/CropEditor'
import { grabFrame, liveTime } from '../frames'
import { cropRect } from '../videoEdit'
import op from './op'
import { label } from '../../../canvas/derive'

export default {
  op,
  entries: [{
    bar: 'video', slot: 'breakdown', order: 2,
    item: (c) => {
      const [w, h] = c.meta
      const apply = (box: { x: number; y: number; w: number; h: number }) => {
        c.show(null)
        c.derive({ type: 'cropVideo', ...cropRect(box, w, h) }, label('tools.crop'), true)
      }
      const pixels = (box: { x: number; y: number; w: number; h: number }): [number, number] => { const r = cropRect(box, w, h); return [r.w, r.h] }
      return {
        label: t('tb.video.crop'), disabled: !w,
        act: () => void grabFrame(c.src, 'current', liveTime(c.node.id)).then((f) => c.show(<CropEditor src={f.url} focusable={false} pixels={pixels} onClose={() => c.show(null)} onApply={apply} />)),
      }
    },
  }],
} satisfies ToolDef
