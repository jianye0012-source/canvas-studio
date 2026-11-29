import { useRef, useState } from 'react'

import { defaultProvider, saveSettings, useBot } from '../../agent/bot'
import { gatherInputs } from '../generate'
import { t } from '../../platform/i18n'
import type { ReelNode } from '../../canvas/store'
import { IconCheck, IconChevron, IconSpark } from '../../ui/icons'
import { Popover } from '../../ui/Popover'

function useWriter() {
  const { providers, settings } = useBot()
  const provider = providers.find((p) => p.id === defaultProvider())
  const modelKey = `bot-model-${provider?.id}`
  const model = String(settings[modelKey] ?? '')
  const options = provider?.model_options ?? provider?.models.map((m) => ({ value: m, label: m, group: '' })) ?? []
  return { providers, provider, modelKey, model, options }
}

export function TextModelPicker({ node }: { node: ReelNode }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const { providers, provider, modelKey, model, options } = useWriter()
  const label = options.find((o) => o.value === model)?.label ?? provider?.label ?? t('bot.pickAgent')
  const blind = provider && !provider.attachments && gatherInputs(node).images.length > 0
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}${blind ? ' cr-gen-pick-warn' : ''}`} title={blind ? t('textModel.noImages') : label} onClick={() => setOpen(!open)}>
        <IconSpark /><span className="cr-gen-pick-text">{label}</span><IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-model-menu cr-agent-pick">
        <h4>{t('director.agent')}</h4>
        {providers.map((p) => (
          <button key={p.id} disabled={!p.available} className={`cr-model-item${p.id === provider?.id ? ' is-active' : ''}`} onClick={() => void saveSettings({ 'bot-provider': p.id })}>
            <span className="cr-model-icon"><IconSpark /></span>
            <span className="cr-model-text">
              <b>{p.label}</b>
              <small>{p.available ? (p.attachments ? t('textModel.readsImages') : t('textModel.textOnly')) : p.detail || t('bot.unavailable')}</small>
            </span>
          </button>
        ))}
        {options.length > 0 && (
          <>
            <h4>{t('director.model')}</h4>
            {[{ value: '', label: t('bot.defaultModel'), group: '' }, ...options].map((o) => (
              <button key={o.value} className={`cr-agent-model-row${o.value === model ? ' is-active' : ''}`} onClick={() => { void saveSettings({ [modelKey]: o.value }); setOpen(false) }}>
                <span>{o.label}</span>{o.group && <small>{o.group}</small>}{o.value === model && <IconCheck />}
              </button>
            ))}
          </>
        )}
      </Popover>
    </>
  )
}
