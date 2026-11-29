import { stroke } from '../../ui/icons'

type P = { size?: number }

export const IconThumbUp = ({ size = 14 }: P) => stroke(size, <path d="M6.5 9l3-5.5a1.8 1.8 0 012.3 2.1L11 8.5h4a1.5 1.5 0 011.5 1.8l-1.2 5a1.5 1.5 0 01-1.5 1.2H6.5zM6.5 9H4v7.5h2.5" />)
export const IconThumbDown = ({ size = 14 }: P) => stroke(size, <path d="M13.5 11l-3 5.5a1.8 1.8 0 01-2.3-2.1L9 11.5H5a1.5 1.5 0 01-1.5-1.8l1.2-5A1.5 1.5 0 016.2 3.5h7.3zM13.5 11H16V3.5h-2.5" />)
export const IconDock = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M12 4v12" /></>)
export const IconFloat = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="4" width="14" height="12" rx="2" /><rect x="10" y="9.5" width="5" height="4.5" rx="1" /></>)
export const IconNewChat = ({ size = 16 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M10 7v6M7 10h6" /></>)
export const IconAuto = ({ size = 16 }: P) => stroke(size, <><path d="M16 10a6 6 0 11-1.8-4.3M16 3.5v3h-3" /><path d="M7.5 10l2 2 3.5-4" /></>)
export const IconArrowRight = ({ size = 14 }: P) => stroke(size, <path d="M4 10h12M11 5l5 5-5 5" />)
export const IconReply = ({ size = 14 }: P) => stroke(size, <path d="M5 4v6a2 2 0 0 0 2 2h9M12 8l4 4-4 4" />)
export const IconCanvas = ({ size = 16 }: P) => stroke(size, (
  <>
    <rect x="3" y="3.5" width="5.5" height="5.5" rx="1.2" />
    <rect x="11.5" y="11" width="5.5" height="5.5" rx="1.2" />
    <path d="M8.5 6.3h3a2 2 0 012 2V11" />
  </>
))
export const IconDoc = ({ size = 16 }: P) => stroke(size, <><path d="M5 2.5h7l3.5 3.5v11.5H5z" /><path d="M12 2.5V6h3.5M7.5 10h5M7.5 13h3.5" /></>)
export const IconQuill = ({ size = 16 }: P) => stroke(size, <path d="M16.5 3.5c-6 0-10 4-11 10.5l-2 2.5M5.5 14c3.5 0 6.5-1.5 8-4.5H10c2.5-1 4-3 4.5-6" />)
export const IconAudience = ({ size = 18 }: P) => stroke(size, (
  <>
    <circle cx="7.5" cy="7.5" r="2.5" />
    <circle cx="13.5" cy="8.5" r="2" />
    <path d="M3 16c.5-2.6 2.3-4 4.5-4s4 1.4 4.5 4M12.5 12.3c1.8 0 3.6 1 4 3.7" />
  </>
))
export const IconSmile = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M7 11.5c.8 1.2 1.8 1.8 3 1.8s2.2-.6 3-1.8M7.5 8h.01M12.5 8h.01" /></>)
export const IconGlobe = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c2 2 2.8 4.3 2.8 7s-.8 5-2.8 7c-2-2-2.8-4.3-2.8-7S8 5 10 3z" /></>)
export const IconHook = ({ size = 18 }: P) => stroke(size, <path d="M10 3v8.5a3 3 0 01-6 0V10M10 3l2.5 2.5M10 3L7.5 5.5" />)
export const IconPalette = ({ size = 18 }: P) => stroke(size, (
  <>
    <path d="M10 3a7 7 0 000 14c1 0 1.5-.7 1.5-1.4 0-1.2-1.2-1.4-1.2-2.4 0-.8.6-1.2 1.4-1.2H14a3 3 0 003-3C17 5.6 13.9 3 10 3z" />
    <path d="M6.5 9h.01M8.5 6h.01M12 6h.01" />
  </>
))
