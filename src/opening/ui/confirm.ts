import { isKind, type ReelNode } from '../../canvas/store'
import { t } from '../../platform/i18n'
import { ask } from '../../ui/ask'
import { hasOpening } from '../store'

export async function confirmNodeDelete({ nodes }: { nodes: ReelNode[] }) {
  if (!nodes.some((n) => isKind(n, 'video') && hasOpening(n.data.opening))) return true
  return ask({ title: t('op.deleteNodeTitle'), message: t('op.deleteNodeMessage'), confirm: t('op.deleteNodeConfirm'), cancel: t('op.deleteNodeCancel'), danger: true })
}
