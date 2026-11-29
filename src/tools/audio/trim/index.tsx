import { t } from '../../../platform/i18n'
import { IconScissors } from '../../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'audio', slot: 'edit', order: 0, item: (c) => ({ icon: <IconScissors size={16} />, label: t('tb.audio.trim'), act: () => c.open('trim') }) }],
  modes: { trim: { bar: part(() => import('../../../audio/ui/AudioBars').then((m) => m.TrimBar)), bottom: true } },
} satisfies ToolDef
