import { useState } from 'react'

import { pickRows, planRows, runPicked, type Pick } from '../planNodes'
import { focusOn } from '../../canvas/focus'
import { t } from '../../platform/i18n'
import { useReel } from '../../canvas/store'
import { toast } from '../../ui/Toast'
import { IconCheck, KIND_ICONS } from '../../ui/icons'
import '../../styles/agent-cards.css'

const PICKS: Pick[] = ['waiting', 'image', 'video', 'all', 'none']

export function PlanTable({ steps }: { steps: { title?: string; nodes?: unknown }[] }) {
  const nodes = useReel((s) => s.nodes)
  const [picked, setPicked] = useState<string[]>([])
  const rows = planRows(steps, nodes)
  if (!rows.length) return null
  const live = picked.filter((id) => rows.some((r) => r.id === id && r.node))
  const toggle = (id: string) => setPicked(live.includes(id) ? live.filter((x) => x !== id) : [...live, id])
  const go = async () => {
    const { started, skipped } = await runPicked(live)
    if (skipped.length) toast(t('agent.planTable.skipped', skipped.length), true)
    if (started.length) setPicked([])
  }
  return (
    <div className="cr-plan-table">
      <div className="cr-plan-picks">
        {PICKS.map((p) => <button key={p} onClick={() => setPicked(pickRows(rows, p))}>{t(`agent.planTable.pick.${p}`)}</button>)}
        <span className="cr-gen-fill" />
        <button className="is-primary" disabled={!live.length} onClick={() => void go()}>{t('agent.planTable.run', live.length)}</button>
      </div>
      <table>
        <tbody>
          {rows.map((r) => {
            const Icon = KIND_ICONS[r.node?.type ?? 'image'] ?? KIND_ICONS.image
            const on = live.includes(r.id)
            return (
              <tr key={r.id} className={r.node ? '' : 'is-missing'}>
                <td>
                  <button className="cr-pask-box-btn" aria-pressed={on} disabled={!r.node} aria-label={t('agent.planTable.pickOne', r.node?.data.name ?? r.id)} onClick={() => toggle(r.id)}>
                    <span className="cr-pask-box">{on && <IconCheck size={10} />}</span>
                  </button>
                </td>
                <td><button className="cr-plan-node" disabled={!r.node} onClick={() => focusOn([r.id])}><Icon size={14} /><span>{r.node?.data.name ?? r.id}</span></button></td>
                <td className="cr-plan-step" title={r.step}>{r.step}</td>
                <td><span className={`cr-plan-state is-${r.state}`}>{r.state === 'running' && <span className="cr-spinner cr-spinner-xs" />}{t(`agent.planTable.state.${r.state}`)}</span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
