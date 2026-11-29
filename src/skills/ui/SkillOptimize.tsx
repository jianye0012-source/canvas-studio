import { useState } from 'react'

import { t } from '../../platform/i18n'
import { ask } from '../../platform/llm'
import { fill } from '../../platform/prompt'
import { IconWand } from '../../ui/icons'
import { Markdown } from '../../ui/Markdown'
import { toast } from '../../ui/Toast'
import { toastLlmError } from '../../ui/agentSettings'
import optimize from '../prompts/optimize.md?raw'

export const SYSTEM = fill(optimize)

const unfence = (text: string) => text.replace(/^```\w*\n([\s\S]*?)\n```$/, '$1').trim()

interface Props { content: string; context: string; disabled: boolean; onApply: (text: string) => void }

export function SkillOptimize({ content, context, disabled, onApply }: Props) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const run = async () => {
    if (!content.trim()) return toast(t('skills.optimizeEmpty'), true)
    setBusy(true)
    try {
      const text = unfence(await ask(`${context}\n\nSkill content to improve:\n${content}`, SYSTEM))
      if (!text) toast(t('skills.optimizeNothing'), true)
      else setResult(text)
    } catch (e) {
      toastLlmError(e, t('skills.optimizeFailed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <button className="cr-skill-tool is-icon" title={t('skills.optimizeTitle')} disabled={disabled || busy} onClick={() => void run()}>
        {busy ? <span className="cr-spinner cr-spinner-xs" /> : <IconWand size={14} />}
      </button>
      {result !== null && (
        <div className="cr-dialog-mask" onClick={() => setResult(null)}>
          <div className="cr-skill-expanded" onClick={(e) => e.stopPropagation()}>
            <header>
              <b>{t('skills.optimizeResult')}</b>
              <span className="cr-gen-fill" />
              <button className="cr-btn" onClick={() => setResult(null)}>{t('skills.cancel')}</button>
              <button className="cr-btn is-primary" onClick={() => { onApply(result); setResult(null) }}>{t('skills.confirm')}</button>
            </header>
            <div className="cr-skill-optimized"><Markdown text={result} /></div>
          </div>
        </div>
      )}
    </>
  )
}
