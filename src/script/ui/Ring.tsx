import type { Stage } from '../stages'

export function Ring({ n, stage, size = 36 }: { n: number; stage: Stage; size?: number }) {
  const r = 14
  const c = 2 * Math.PI * r
  const part = stage.total ? stage.ready / stage.total : 0
  return (
    <svg className="cr-sc-ring" width={size} height={size} viewBox="0 0 36 36" aria-hidden>
      <circle cx="18" cy="18" r={r} fill="none" stroke="#525252" strokeWidth="3" />
      {part > 0 && <circle cx="18" cy="18" r={r} fill="none" stroke={stage.done ? '#3ecf8e' : '#f7f7f7'} strokeWidth="3" strokeDasharray={`${c * part} ${c}`} transform="rotate(-90 18 18)" />}
      <text x="18" y="18" dominantBaseline="central" textAnchor="middle" fontSize="13" fontWeight="600" fill="rgba(247,247,247,0.9)">{n}</text>
    </svg>
  )
}
