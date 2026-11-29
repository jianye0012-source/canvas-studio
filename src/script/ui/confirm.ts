import { isKind, type ReelNode } from '../../canvas/store'
import { t } from '../../platform/i18n'
import { ask } from '../../ui/ask'

export const confirmRegenerate = async (node: ReelNode) => !isKind(node, 'script')
  || !node.data.script?.shots.length
  || ask({ title: t('script.regenerateTitle'), message: t('script.regenerateConfirm'), confirm: t('script.regenerateStart') })
