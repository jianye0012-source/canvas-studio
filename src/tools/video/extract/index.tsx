import { t } from '../../../platform/i18n'
import { block, silent } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import op from './op'
import { label } from '../../../canvas/derive'

export default {
  op,
  entries: [{
    bar: 'video', slot: 'extract', order: 0,
    item: (c) => ({
      label: t('tools.extractAudio'), ...block(silent(c)),
      act: () => {
        c.derive({ type: 'extractAudio' }, label('tb.track', c.node.data.name), true)
        c.derive({ type: 'muteVideo' }, label('tb.silent', c.node.data.name), true)
      },
    }),
  }],
} satisfies ToolDef
