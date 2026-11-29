import { t } from '../../platform/i18n'
import { longGroup, showProcess } from '../longVideo'
import { useReel, type ReelNode } from '../../canvas/store'
import { stroke } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import '../../styles/generation.css'

export const IconLong = ({ size = 16 }: { size?: number }) => stroke(size, <><rect x="2.5" y="5" width="15" height="10" rx="2" /><path d="M6 5v10M10 5v10M14 5v10" /></>)

export function LongProcessButton({ node }: { node: ReelNode }) {
  const group = useReel(() => longGroup(node.id))
  if (!group || node.data.job) return null
  return <button className="cr-long-process nodrag" onClick={() => { if (showProcess(node.id)) toast(t('long.expanded')) }}>{t(node.data.error ? 'long.successClips' : 'long.process')}</button>
}
