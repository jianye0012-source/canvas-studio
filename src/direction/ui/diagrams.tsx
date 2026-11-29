import type { ReactNode } from 'react'

const W = 160
const H = 90

const guide = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.2, strokeDasharray: '4 3', opacity: 0.55 }
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
const solid = { fill: 'var(--accent)', stroke: 'none' }

const figure = (x: number, y: number, s = 1) => (
  <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
    <circle cx="0" cy="-15" r="5" {...solid} />
    <path d="M-7 12 L-5 -6 Q0 -10 5 -6 L7 12 Z" {...solid} />
  </g>
)

const SHAPES: Record<string, ReactNode> = {
  thirds: <>
    <path d={`M${W / 3} 0V${H}M${(2 * W) / 3} 0V${H}M0 ${H / 3}H${W}M0 ${(2 * H) / 3}H${W}`} {...guide} />
    <path d={`M0 ${(2 * H) / 3 + 6}H${W}`} {...line} />
    {figure(W / 3, (2 * H) / 3 - 4)}
  </>,
  centered: <>
    <path d={`M${W / 2} 0V${H}M0 ${H / 2}H${W}`} {...guide} />
    <rect x={W / 2 - 22} y={H / 2 - 26} width="44" height="52" {...guide} />
    {figure(W / 2, H / 2 + 12, 1.3)}
  </>,
  symmetry: <>
    <path d={`M${W / 2} 0V${H}`} {...guide} />
    <path d="M18 84V26L40 12V84M142 84V26L120 12V84M55 84V40M105 84V40" {...line} />
    {figure(W / 2, 64)}
  </>,
  diagonal: <>
    <path d={`M0 ${H}L${W} 0`} {...guide} />
    <path d="M8 86L70 50M90 38L152 4" {...line} />
    {figure(80, 52, 1.1)}
  </>,
  'l-shape': <>
    <path d="M22 6V78H150" {...line} />
    <path d="M14 6V86H156" {...guide} />
    {figure(70, 60, 1.1)}
  </>,
  's-curve': <>
    <path d="M30 90C150 70 10 45 110 30S100 8 90 4" {...line} />
    {figure(96, 22, 0.6)}
  </>,
  'frame-in-frame': <>
    <rect x="44" y="12" width="72" height="72" rx="2" {...line} />
    <path d="M44 12Q80 -6 116 12" {...line} />
    {figure(80, 62, 1.1)}
  </>,
  'leading-lines': <>
    <path d="M0 90L74 46M160 90L86 46M0 0L74 40M160 0L86 40" {...line} />
    <rect x="74" y="38" width="12" height="10" {...guide} />
    {figure(80, 50, 0.45)}
  </>,
  triangle: <>
    <path d="M30 84L80 14L130 84Z" {...guide} />
    {figure(80, 34, 0.9)}
    {figure(44, 72)}
    {figure(116, 72)}
  </>,
  'negative-space': <>
    <path d={`M0 ${H - 14}H${W}`} {...guide} />
    {figure(132, 70, 0.5)}
  </>,
  'golden-spiral': <>
    <path d="M7 0H153V90H7ZM97 0V90M97 56H153M119 56V90M97 68H119" {...guide} />
    <path d="M7 90A90 90 0 0 1 97 0A56 56 0 0 1 153 56A34 34 0 0 1 119 90A22 22 0 0 1 97 68A13 13 0 0 1 110 55" {...line} />
    {figure(110, 72, 0.55)}
  </>,
  layers: <>
    <path d="M0 90V30Q10 22 22 30V90" {...line} />
    <path d="M0 74H160" {...guide} />
    <path d="M96 40L118 22L140 40L160 30" {...guide} />
    {figure(70, 62)}
  </>,
  pattern: <>
    {[20, 44, 68, 92, 116, 140].map((x) => <path key={x} d={`M${x} 84V24`} {...line} />)}
    {figure(104, 66, 0.9)}
  </>,
}

export function CompositionDiagram({ id, size = 'md' }: { id: string; size?: 'sm' | 'md' }) {
  return (
    <svg className={`cr-dir-diagram is-${size}`} viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <rect x="0.5" y="0.5" width={W - 1} height={H - 1} rx="4" fill="none" stroke="currentColor" opacity="0.25" />
      {SHAPES[id]}
    </svg>
  )
}

export function RhythmDiagram({ shots }: { shots: number[] }) {
  const total = shots.reduce((a, b) => a + b, 0)
  const gap = 2
  const usable = W - gap * (shots.length - 1)
  let x = 0
  return (
    <svg className="cr-dir-rhythm" viewBox={`0 0 ${W} 18`} aria-hidden="true">
      {shots.map((s, i) => {
        const w = (s / total) * usable
        const rect = <rect key={i} x={x} y="2" width={w} height="14" rx="2" fill={i % 2 ? 'currentColor' : 'var(--accent)'} opacity={i % 2 ? 0.45 : 0.85} />
        x += w + gap
        return rect
      })}
    </svg>
  )
}

export function PaletteStrip({ colors, size = 'md' }: { colors: string[]; size?: 'sm' | 'md' }) {
  return (
    <span className={`cr-dir-strip is-${size}`} aria-hidden="true">
      {colors.map((c, i) => <i key={`${c}-${i}`} style={{ background: c }} />)}
    </span>
  )
}
