import { currentChat, sendMessage, useBot, type Ref } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { isHidden, skillFiles, skillName, useSkills, type Skill } from '../skills'
import { toast } from '../../ui/Toast'

const CREATOR = 'builtin:skill-creator'

export function applySkill(ref: string) {
  useSkills.setState({ picked: ref, library: false, detail: null })
  useBot.setState({ open: true })
}

export const mySkills = () => useSkills.getState().mine.filter((s) => !isHidden(s))

export const skillList = () => `[My Skills: ${mySkills().map((s) => `${s.id} "${skillName(s)}"`).join(', ')}]`

export const skillSource = (s: Skill) => `[Skill to update: ${s.id} "${skillName(s)}"]\n${skillFiles(s).map((f) => `--- File: ${f.path} ---\n${f.content}`).join('\n\n')}`

export function createInChat(text: string, context = '', refs: Ref[] = []) {
  if (currentChat()?.busy) return toast(t('skills.chatBusy'), true)
  useSkills.setState({ library: false, detail: null })
  useBot.setState({ open: true })
  sendMessage(text, refs, context, CREATOR).catch((e) => toast(e instanceof Error ? e.message : String(e), true))
}
