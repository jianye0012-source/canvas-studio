import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'

export default {
  entries: [{ bar: 'audio', slot: 'voice', order: 0, item: (c) => ({ label: t('tools.saveVoice'), act: () => c.open('saveVoice') }) }],
  modes: { saveVoice: { bar: part(() => import('../../../audio/ui/AudioBars').then((m) => m.NameBar)) } },
} satisfies ToolDef
