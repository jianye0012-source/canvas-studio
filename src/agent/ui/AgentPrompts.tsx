import { useState } from 'react'

import { saveBlocks, type BotBlock, type BotMessage } from '../bot'
import { focusOn } from '../../canvas/focus'
import { t } from '../../platform/i18n'
import { nodeById, useReel } from '../../canvas/store'
import { IconChevron, IconLocate, KIND_ICONS } from '../../ui/icons'
import '../../styles/agent-cards.css'

interface Suggestion { id: string; prompt: string; note?: string }

const APPLIED = 'prompts_applied'

const itemsOf = (use: BotBlock): Suggestion[] => (Array.isArray(use.input?.items) ? use.input!.items.filter((s: Suggestion) => s?.id && s?.prompt) : [])

export function PromptCard({ m, use, result }: { m: BotMessage; use: BotBlock; result?: BotBlock }) {
  const [open, setOpen] = useState(true)
  const nodes = useReel((s) => s.nodes)
  const items = itemsOf(use)
  const saved = m.blocks.find((b) => b.type === APPLIED && b.id === use.id)?.old ?? {}
  const [old, setOld] = useState<Record<string, string>>(saved)
  if (result?.status === 'error' || !items.length) return null
  const save = (next: Record<string, string>) => {
    setOld(next)
    void saveBlocks(m, [...m.blocks.filter((b) => !(b.type === APPLIED && b.id === use.id)), { type: APPLIED, id: use.id, old: next }]).catch(() => {})
  }
  const apply = (list: Suggestion[]) => {
    const next = { ...old }
    for (const s of list) {
      const node = nodeById(s.id)
      if (!node || s.id in next) continue
      next[s.id] = node.data.prompt ?? ''
      useReel.getState().patch(s.id, { prompt: s.prompt })
    }
    save(next)
  }
  const revert = (id: string) => {
    if (nodeById(id)) useReel.getState().patch(id, { prompt: old[id] })
    const { [id]: _, ...rest } = old
    save(rest)
  }
  const pending = items.filter((s) => !(s.id in old) && nodes.some((n) => n.id === s.id))
  return (
    <div className="cr-prompts">
      <button className="cr-plan-head" onClick={() => setOpen(!open)}>
        <b>{String(use.input?.title || t('agent.prompts.title'))}</b>
        <small>{t('agent.prompts.count', items.length - pending.length, items.length)}</small>
        <span className={`cr-plan-chevron${open ? ' is-open' : ''}`}><IconChevron /></span>
      </button>
      {open && items.map((s) => {
        const node = nodes.find((n) => n.id === s.id)
        const Icon = KIND_ICONS[node?.type ?? 'image'] ?? KIND_ICONS.image
        const applied = s.id in old
        return (
          <div key={s.id} className={`cr-prompt-row${applied ? ' is-applied' : ''}`}>
            <header>
              <Icon size={14} /><b>{node?.data.name ?? s.id}</b>
              {node && <button className="cr-review-locate" title={t('director.locate', node.data.name)} onClick={() => focusOn([s.id])}><IconLocate /></button>}
              <span className="cr-gen-fill" />
              {!node ? <small>{t('director.nodeDeleted')}</small>
                : applied ? <button onClick={() => revert(s.id)}>{t('agent.prompts.revert')}</button>
                  : <button className="is-primary" onClick={() => apply([s])}>{t('agent.prompts.apply')}</button>}
            </header>
            {s.note && <small>{s.note}</small>}
            {node && !applied && <del>{node.data.prompt || t('agent.prompts.empty')}</del>}
            <p>{s.prompt}</p>
          </div>
        )
      })}
      {open && pending.length > 1 && (
        <footer><span className="cr-gen-fill" /><button className="is-primary" onClick={() => apply(pending)}>{t('agent.prompts.applyAll', pending.length)}</button></footer>
      )}
    </div>
  )
}
