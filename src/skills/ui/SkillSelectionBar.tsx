import { buildRequest } from '../../agent/modes'
import { t } from '../../platform/i18n'
import type { ReelNode } from '../../canvas/store'
import { nodeItem } from '../../agent/ui/AgentComposer'
import { createInChat } from './skillActions'
import { IconSkill } from './SkillPicker'

export function SkillCreateButton({ nodes }: { nodes: ReelNode[] }) {
  const create = () => {
    const { refs, context } = buildRequest(nodes.map(nodeItem))
    createInChat(t('skills.fromNodes'), context, refs)
  }
  return <button className="cr-nt-btn" onClick={create}><IconSkill size={14} />{t('skills.createAsSkill')}</button>
}
