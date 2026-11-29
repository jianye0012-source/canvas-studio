import { stroke } from '../../ui/icons'

type P = { size?: number }

export const IconPreset = ({ size = 18 }: P) => stroke(size, (
  <>
    <rect x="3" y="3" width="5.5" height="5.5" rx="1.5" />
    <rect x="3" y="11.5" width="5.5" height="5.5" rx="1.5" />
    <rect x="11.5" y="11.5" width="5.5" height="5.5" rx="1.5" />
    <path d="M14.25 3v5.5M11.5 5.75H17" />
  </>
))
export const IconTranslate = ({ size = 18 }: P) => stroke(size, <path d="M3 4.5h7M6.5 3v1.5M8.5 4.5c-.6 3-2.6 5.4-5.5 6.5M5 7c.8 1.6 2.2 2.9 4 3.7M10.5 17l3-7.5 3 7.5M11.5 14.5h4" />)
export const IconStoryboard = ({ size = 16 }: P) => stroke(size, <path d="M4 3.5v13M7.5 3.5v13M10.5 3.5l5 12.5" />)
export const IconGrid = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 10h14M10 3v14" /></>)
export const IconGrid9 = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 7.7h14M3 12.3h14M7.7 3v14M12.3 3v14" /></>)
export const IconRewind = ({ size = 16 }: P) => stroke(size, <><path d="M4 10a6 6 0 106-6 6 6 0 00-4.5 2M4 3.5V6.5h3" /><path d="M10 7v3l2 1.5" /></>)
export const IconPortrait = ({ size = 16 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><circle cx="10" cy="8.5" r="2.3" /><path d="M5.5 15.2c1-1.9 2.6-2.9 4.5-2.9s3.5 1 4.5 2.9" /></>)
export const IconLight = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 13l4-4 3 3M12 6.5h2.5" /></>)
export const IconPanorama = ({ size = 16 }: P) => stroke(size, <path d="M3 6c4.5-1.5 9.5-1.5 14 0v8c-4.5-1.5-9.5-1.5-14 0z" />)
export const IconFace = ({ size = 16 }: P) => stroke(size, (
  <path d="M3 6.5V4.5a1.5 1.5 0 011.5-1.5h2M13.5 3h2A1.5 1.5 0 0117 4.5v2M17 13.5v2a1.5 1.5 0 01-1.5 1.5h-2M6.5 17h-2A1.5 1.5 0 013 15.5v-2M7.5 8v1M12.5 8v1M8 13c1.2.8 2.8.8 4 0" />
))
export const IconBadge = ({ size = 16 }: P) => stroke(size, (
  <>
    <rect x="3.5" y="3" width="13" height="14" rx="2" />
    <circle cx="10" cy="8.5" r="2.2" />
    <path d="M6.5 14.5c.7-1.6 2-2.4 3.5-2.4s2.8.8 3.5 2.4" />
  </>
))
export const IconProduct = ({ size = 16 }: P) => stroke(size, <><rect x="4.5" y="3" width="11" height="14" rx="2" /><path d="M8 3v14" /></>)
export const IconModeText = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2.5" /><path d="M7 7h6M10 7v6.5" /></>)
export const IconModeRef = ({ size = 16 }: P) => stroke(size, <path d="M11 3H5a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2V9M15 2.5v5M12.5 5h5" />)
export const IconModeFrames = ({ size = 16 }: P) => stroke(size, <path d="M12 3H5a2 2 0 00-2 2v10a2 2 0 002 2h4M14 9.5v8M14 9.5l3.5 2.5-3.5 2.5" />)
export const IconModeImages = ({ size = 16 }: P) => stroke(size, <><rect x="5.5" y="5.5" width="11.5" height="11.5" rx="2" /><path d="M3 13V5a2 2 0 012-2h8M5.5 14l3.5-3 3 2.5 1.5-1.5 3.5 3" /></>)
export const IconModeVideo = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="4.5" width="14" height="11" rx="2.5" /><path d="M8.5 7.8v4.4l3.7-2.2z" /></>)
export const IconModeEdit = ({ size = 16 }: P) => stroke(size, <path d="M10 4.5H5a2 2 0 00-2 2v8a2 2 0 002 2h8a2 2 0 002-2V12M14.2 3.3l2.5 2.5-6.2 6.2-3 .5.5-3z" />)
export const IconModeTalk = ({ size = 16 }: P) => stroke(size, (
  <>
    <circle cx="8" cy="7.5" r="3" />
    <path d="M2.5 16.5c.8-2.6 2.9-4 5.5-4s4.7 1.4 5.5 4M14.5 5.5c.8.8.8 3.2 0 4M16.5 3.5c1.8 1.8 1.8 6.2 0 8" />
  </>
))
export const IconStar = ({ size = 16 }: P) => stroke(size, <path d="M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z" />)
export const IconStarFilled = ({ size = 16 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden><path d="M10 2.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 8.1l5-.7z" fill="currentColor" /></svg>
)
export const IconFilter = ({ size = 16 }: P) => stroke(size, <path d="M3.5 5.5h13M6 10h8M8.5 14.5h3" />)
export const IconCanvas = ({ size = 16 }: P) => stroke(size, <path d="M3.5 3.5l11 4.5-4.5 1.5-1.5 4.5zM12 12l4.5 4.5" />)
export const IconFill = ({ size = 16 }: P) => stroke(size, (
  <path d="M3 7V4.5A1.5 1.5 0 014.5 3H7M13 3h2.5A1.5 1.5 0 0117 4.5V7M17 13v2.5a1.5 1.5 0 01-1.5 1.5H13M7 17H4.5A1.5 1.5 0 013 15.5V13M7.5 10h5M10 7.5v5" />
))
