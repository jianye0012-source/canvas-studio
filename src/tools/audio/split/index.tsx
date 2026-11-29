import { smartSplit } from '../../../audio/audioSplit'
import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'

export default {
  entries: [
    { bar: 'audio', slot: 'split', order: 0, item: (c) => ({ label: t('media.split.smart'), title: t('media.split.smartTip'), act: () => void smartSplit(c.node, c.src) }) },
    { bar: 'audio', slot: 'split', order: 1, item: (c) => ({ label: t('media.split.custom'), act: () => c.open('audioSplit') }) },
  ],
  modes: { audioSplit: { bar: part(() => import('../../../audio/ui/AudioSplitBar').then((m) => m.AudioSplitBar)), bottom: true } },
} satisfies ToolDef
