import { stroke } from '../ui/icons'

type P = { size?: number }

export const IconPlay = ({ size = 16 }: P) => stroke(size, <path d="M6 4.5v11l9-5.5z" />)
export const IconPause = ({ size = 16 }: P) => stroke(size, <path d="M7 4.5v11M13 4.5v11" />)
export const IconRewind = ({ size = 16 }: P) => stroke(size, <><path d="M5.5 6.5a6 6 0 11-1 5" /><path d="M5.5 3v3.5H9" /></>)
export const IconLoop = ({ size = 16 }: P) => stroke(size, <path d="M4 9V8a2.5 2.5 0 012.5-2.5H15M12.5 3l2.5 2.5L12.5 8M16 11v1a2.5 2.5 0 01-2.5 2.5H5M7.5 17L5 14.5 7.5 12" />)
export const IconFit = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="4.5" width="14" height="11" rx="1.5" /><path d="M3 11.5h14" /></>)
export const IconDiamond = ({ size = 12, filled = false }: P & { filled?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 12 12" aria-hidden><path d="M6 1l5 5-5 5-5-5z" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.2} /></svg>
)
export const IconPath = ({ size = 14 }: P) => stroke(size, <><circle cx="10" cy="10" r="6.5" /><circle cx="10" cy="10" r="2" /><path d="M16.5 10h1.5" /></>)
export const IconLine = ({ size = 16 }: P) => stroke(size, <path d="M3.5 10h13" />)
export const IconRect = ({ size = 16 }: P) => stroke(size, <rect x="4" y="4" width="12" height="12" rx="1.5" />)
export const IconPencil = ({ size = 16 }: P) => stroke(size, <path d="M4 16l1-4 8.5-8.5a2.1 2.1 0 013 3L8 15zM12 5l3 3" />)
export const IconPen = ({ size = 16 }: P) => stroke(size, <><path d="M10 3l5 6-3.5 7h-3L5 9z" /><circle cx="10" cy="10" r="1.3" /><path d="M10 3v5.7" /></>)
export const IconMove = ({ size = 16 }: P) => stroke(size, <><path d="M15.5 9a5.5 5.5 0 10-1.6 4.1" /><path d="M15.5 4.5V9H11" /><circle cx="9.5" cy="10" r="1.4" /></>)
export const IconTimeline = ({ size = 20 }: P) => stroke(size, <><path d="M3.5 6h13M3.5 10h13M3.5 14h13" /><path d="M7 4.5v3M12.5 8.5v3M9 12.5v3" strokeWidth={2} /></>)
export const IconPrev = ({ size = 10 }: P) => stroke(size, <path d="M12.5 5l-5 5 5 5" />)
export const IconNext = ({ size = 10 }: P) => stroke(size, <path d="M7.5 5l5 5-5 5" />)
