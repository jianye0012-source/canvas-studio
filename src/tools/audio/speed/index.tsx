import { t } from '../../../platform/i18n'
import { IconSpeed } from '../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [{ bar: 'audio', slot: 'edit', order: 1, item: (c) => ({ icon: <IconSpeed />, label: t('tb.audio.speed'), act: () => c.open('speed') }) }],
  modes: { speed: { bar: part(() => import('../../../audio/ui/AudioBars').then((m) => m.SpeedBar)), bottom: true } },
} satisfies ToolDef
