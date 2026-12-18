import { stroke } from '../../ui/icons'

type P = { size?: number }

export const IconPortrait = ({ size = 16 }: P) => stroke(size, <><circle cx="10" cy="7.5" r="3.5" /><path d="M4 17c.6-3.3 3-5.2 6-5.2s5.4 1.9 6 5.2M8.6 7.6h.01M11.4 7.6h.01" /></>)
export const IconPanorama = ({ size = 16 }: P) => stroke(size, <>
  <path d="M3.5 9.5C2.6 10 2 10.6 2 11.3c0 1.9 3.6 3.4 8 3.4s8-1.5 8-3.4c0-.7-.6-1.3-1.5-1.8" />
  <path d="M8.5 13.2l1.5 1.5-1.5 1.5M7 4.5h2.5L8 6.5c1 0 1.6.6 1.6 1.4S9 9.4 8 9.4 6.6 9 6.5 8.4M12.8 4.5a1.5 1.5 0 011.5 1.5v2a1.5 1.5 0 01-3 0V6a1.5 1.5 0 011.5-1.5z" />
</>)
export const IconAngles = ({ size = 16 }: P) => stroke(size, <><ellipse cx="10" cy="10" rx="7.5" ry="3" /><path d="M10 2.5v15M13.5 15.5l2-.5-.6-2" /><circle cx="10" cy="10" r="1.2" /></>)
export const IconLight = ({ size = 16 }: P) => stroke(size, <path d="M4 11.5a6 6 0 0112 0zM10 3v2M4.3 5.3l1.4 1.4M15.7 5.3l-1.4 1.4M5 14.5h10M7 17h6" />)
export const IconHd = ({ size = 16 }: P) => stroke(size, <><rect x="2.5" y="4.5" width="15" height="11" rx="2" /><path d="M6 8v4M8.5 8v4M6 10h2.5M11 8v4h1.2a2 2 0 000-4z" /></>)
export const IconOutpaint = ({ size = 16 }: P) => stroke(size, <><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" /><rect x="7" y="7" width="6" height="6" rx="1" /></>)
export const IconInpaint = ({ size = 16 }: P) => stroke(size, <><path d="M9 3.5H5a1.5 1.5 0 00-1.5 1.5v10A1.5 1.5 0 005 16.5h10a1.5 1.5 0 001.5-1.5v-4" /><path d="M14.5 3l2.5 2.5-6 6H8.5V9z" /></>)
export const IconEraser = ({ size = 16 }: P) => stroke(size, <path d="M8 16.5h8.5M3.8 11.7l7.5-7.5a1.5 1.5 0 012.1 0l2.4 2.4a1.5 1.5 0 010 2.1L9.5 15H6.5z" />)
export const IconCutout = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 9l6-6M3 15L15 3M8 17l9-9M14 17l3-3" /></>)
export const IconVectorize = ({ size = 16 }: P) => stroke(size, <>
  <path d="M4.5 14C5 8.5 8.5 5 14 4.5M4.5 14l5-5.5" />
  <rect x="2.5" y="14" width="4" height="4" rx="1" /><rect x="14" y="2.5" width="4" height="4" rx="1" /><circle cx="10.5" cy="7.5" r="1.2" />
</>)
export const IconCrop = ({ size = 16 }: P) => stroke(size, <path d="M5.5 2.5v10.5a1.5 1.5 0 001.5 1.5h10.5M2.5 5.5h10.5a1.5 1.5 0 011.5 1.5v10.5" />)
export const IconElement = ({ size = 16 }: P) => stroke(size, <><path d="M16 9.5A6.5 6.5 0 119.5 3" /><path d="M14 2.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7zM7.5 10.5l2 2 4-4.5" /></>)
export const IconSplitGrid = ({ size = 16 }: P) => stroke(size, <path d="M7 2.5v15M13 2.5v15M2.5 7h15M2.5 13h15" />)
export const IconAnnotate = ({ size = 16 }: P) => stroke(size, <path d="M12.5 3.5l3 3-7.5 7.5H5v-3zM3 17h14" />)
export const IconRotate = ({ size = 16 }: P) => stroke(size, <><path d="M10 3.5v13M3 13.5l4-7v7zM17 13.5l-4-7v7z" /></>)
export const IconReshoot = ({ size = 16 }: P) => stroke(size, <><rect x="3.5" y="4.5" width="10" height="11" rx="1.5" /><path d="M13.5 8l3-1.5v7l-3-1.5M7 8v4l3-2z" /></>)
export const IconNoSubtitle = ({ size = 16 }: P) => stroke(size, <><path d="M5 4h10.5A1.5 1.5 0 0117 5.5V15M15 16H4.5A1.5 1.5 0 013 14.5V5" /><path d="M6 12.5h3M11.5 12.5h1M3 3l14 14" /></>)
export const IconSeparate = ({ size = 16 }: P) => stroke(size, <><rect x="2.5" y="5" width="10" height="10" rx="1.5" /><path d="M15 7.5v5M17.5 6v8M12.5 9l2.5-1.5M12.5 11l2.5 1.5" /></>)
export const IconCapture = ({ size = 16 }: P) => stroke(size, (
  <>
    <path d="M3 6.5v-2A1.5 1.5 0 014.5 3h2M13.5 3h2A1.5 1.5 0 0117 4.5v2M17 13.5v2a1.5 1.5 0 01-1.5 1.5h-2M6.5 17h-2A1.5 1.5 0 013 15.5v-2" />
    <circle cx="10" cy="10" r="3" />
  </>
))
export const IconReplace = ({ size = 14 }: P) => stroke(size, <path d="M4 7h11l-3-3M16 13H5l3 3" />)
export const IconSpeed = ({ size = 16 }: P) => stroke(size, <><path d="M3.5 14a7 7 0 1113 0" /><path d="M10 13l3.5-4.5" /></>)
export const IconBox = ({ size = 16 }: P) => stroke(size, <rect x="3.5" y="4.5" width="13" height="11" rx="1" strokeDasharray="2.5 2" />)
export const IconPen = ({ size = 16 }: P) => stroke(size, <path d="M13.5 3l3.5 3.5-9 9-4.5 1 1-4.5zM11.5 5l3.5 3.5" />)
export const IconAngle = ({ size = 16 }: P) => stroke(size, <path d="M4 3.5v13h13M4 10.5a6 6 0 016 6" />)
export const IconRotate90 = ({ size = 16 }: P) => stroke(size, <><path d="M4.5 11.5a5.5 5.5 0 109.5-4" /><path d="M14.5 3.5v4h-4" /></>)
export const IconFlipX = ({ size = 16 }: P) => stroke(size, <path d="M10 2.5v15M7.5 6L3 10l4.5 4zM12.5 6l4.5 4-4.5 4z" />)
export const IconFlipY = ({ size = 16 }: P) => stroke(size, <path d="M2.5 10h15M6 7.5L10 3l4 4.5zM6 12.5l4 4.5 4-4.5z" />)
