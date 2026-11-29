import { openOpening } from '../../../opening/ui/Editor'
import { t } from '../../../platform/i18n'
import type { ToolDef } from '../../ui/tools'
import { IconOpening } from '../ui/mediaIcons'

export default {
  entries: [{
    bar: 'video', slot: 'more', order: 0,
    item: (c) => ({ icon: <IconOpening />, label: t('op.entry'), title: `${t('op.introTitle')}\n${t('op.introDesc')}`, act: () => openOpening(c.node) }),
  }],
} satisfies ToolDef
