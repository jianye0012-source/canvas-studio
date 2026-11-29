import { ratioOf } from '../../generation/models'
import { stroke } from '../../ui/icons'

type P = { size?: number }

export const IconArrange = ({ size = 18 }: P) => stroke(size, <>
  <rect x="3" y="3" width="5.5" height="5.5" rx="1.2" />
  <rect x="11.5" y="3" width="5.5" height="5.5" rx="1.2" />
  <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.2" />
  <path d="M14.25 11.5v5.5M11.5 14.25h5.5" />
</>)
export const IconLayoutGrid = ({ size = 16 }: P) => stroke(size, <>
  <rect x="3" y="3" width="6" height="6" rx="1" />
  <rect x="11" y="3" width="6" height="6" rx="1" />
  <rect x="3" y="11" width="6" height="6" rx="1" />
  <rect x="11" y="11" width="6" height="6" rx="1" />
</>)
export const IconLayoutRow = ({ size = 16 }: P) => stroke(size, <>
  <rect x="2.5" y="6" width="4" height="8" rx="1" />
  <rect x="8" y="6" width="4" height="8" rx="1" />
  <rect x="13.5" y="6" width="4" height="8" rx="1" />
</>)
export const IconLayoutColumn = ({ size = 16 }: P) => stroke(size, <>
  <rect x="5" y="2.5" width="10" height="4" rx="1" />
  <rect x="5" y="8" width="10" height="4" rx="1" />
  <rect x="5" y="13.5" width="10" height="4" rx="1" />
</>)
export const IconBoard = ({ size = 18 }: P) => stroke(size, <><rect x="2.5" y="4" width="15" height="12" rx="2" /><path d="M10 4v12M2.5 10h15" /><circle cx="6.2" cy="7" r="0.9" /></>)
export const IconUngroup = ({ size = 18 }: P) => stroke(size, <><rect x="2.5" y="2.5" width="8" height="8" rx="1.5" strokeDasharray="2 2" /><rect x="9.5" y="9.5" width="8" height="8" rx="1.5" /></>)
export const IconStitch = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M10 3v14M10 10h7" /></>)
export const IconNumbers = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M7 7.5l1.5-1v5M3 13h14M8 13v4M12 13v4" /></>)
export const IconUnboard = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" strokeDasharray="2.5 2" /><path d="M7 10h6" /></>)
export const IconPreset = ({ size = 18 }: P) => stroke(size, <>
  <circle cx="5" cy="10" r="2" />
  <circle cx="15" cy="4.5" r="2" />
  <circle cx="15" cy="15.5" r="2" />
  <path d="M7 10h2.5c1.5 0 2-1 2.5-2.5L12.8 5.5M9.5 10c1.5 0 2 1 2.5 2.5l.8 2" />
</>)

export function IconRatio({ ratio, size = 16 }: { ratio: string; size?: number }) {
  const r = ratioOf(ratio)
  const room = size * 0.84
  const [w, h] = r >= 1 ? [room, room / r] : [room * r, room]
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} fill="none" stroke="currentColor" strokeWidth={1.3} aria-hidden>
      <rect x={(size - w) / 2} y={(size - h) / 2} width={w} height={h} rx={1.5} />
    </svg>
  )
}
