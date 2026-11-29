import { useEffect, useState } from 'react'

import { useBot } from '../../agent/bot'
import { t } from '../../platform/i18n'
import { useSkills } from '../skills'
import { useReel } from '../../canvas/store'
import { IconClose } from '../../ui/icons'
import { createInChat, mySkills, skillList } from './skillActions'

type Option = 'scratch' | 'conversation' | 'canvas' | 'update' | 'test'

const CONTEXT: Record<Option, () => string> = {
  scratch: () => '',
  conversation: () => '[Skill creator: summarize the conversation above]',
  canvas: () => '[Skill creator: build the Skill from the whole canvas; call get_canvas first]',
  update: skillList,
  test: skillList,
}

function choose(option: Option) {
  useSkills.setState({ intake: false })
  createInChat(t(`skills.intake.${option}`), CONTEXT[option]())
}

function Intake() {
  const [options] = useState<Option[]>(() => {
    const has = {
      scratch: true,
      conversation: useBot.getState().messages.length > 0,
      canvas: useReel.getState().nodes.some((n) => n.type !== 'group'),
      update: mySkills().length > 0,
      test: mySkills().length > 0,
    }
    return (Object.keys(has) as Option[]).filter((k) => has[k])
  })
  const [picked, setPicked] = useState<Option | null>(null)
  useEffect(() => { if (options.length === 1) choose(options[0]) }, [options])
  if (options.length === 1) return null
  return (
    <div className="cr-ask cr-skill-intake">
      <div className="cr-ask-title">{t('skills.intake.question')}<button title={t('skills.close')} onClick={() => useSkills.setState({ intake: false })}><IconClose size={14} /></button></div>
      <div className="cr-nt-chips">
        {options.map((o) => <button key={o} className={picked === o ? 'is-active' : ''} onClick={() => setPicked(o)}>{t(`skills.intake.${o}`)}</button>)}
      </div>
      <button className="cr-nt-apply" disabled={!picked} onClick={() => picked && choose(picked)}>{t('skills.intake.submit')}</button>
    </div>
  )
}

export function SkillIntake() {
  const open = useSkills((s) => s.intake)
  return open ? <Intake /> : null
}
