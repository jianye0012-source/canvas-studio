import type { ReactNode } from 'react'

export const stroke = (size: number, children: ReactNode) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
)

type P = { size?: number }

export const IconPlus = ({ size = 18 }: P) => stroke(size, <path d="M10 4v12M4 10h12" />)
export const IconClose = ({ size = 18 }: P) => stroke(size, <path d="M5 5l10 10M15 5L5 15" />)
export const IconChevron = ({ size = 12 }: P) => stroke(size, <path d="M6 8l4 4 4-4" />)
export const IconChevronRight = ({ size = 12 }: P) => stroke(size, <path d="M8 6l4 4-4 4" />)
export const IconArrowUp = ({ size = 18 }: P) => stroke(size, <path d="M10 16V4M5 9l5-5 5 5" />)
export const IconStop = ({ size = 14 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden><rect x="5" y="5" width="10" height="10" rx="2" fill="currentColor" /></svg>
)
export const IconText = ({ size = 18 }: P) => stroke(size, <><rect x="3" y="3.5" width="14" height="13" rx="2.5" /><path d="M6.5 8h7M6.5 11.5h4.5" /></>)
export const IconImage = ({ size = 18 }: P) => stroke(size, (
  <>
    <rect x="3" y="3.5" width="14" height="13" rx="2.5" />
    <path d="M3.5 14l4-4.5 3.5 3.5 2-2 3.5 3.5" />
    <circle cx="13" cy="7.5" r="1.2" />
  </>
))
export const IconVideo = ({ size = 18 }: P) => stroke(size, <><rect x="3" y="3.5" width="14" height="13" rx="2.5" /><path d="M8.5 7.5v5l4-2.5z" /></>)
export const IconAudio = ({ size = 18 }: P) => stroke(size, <path d="M4 8v4M7 5.5v9M10 3.5v13M13 6.5v7M16 8.5v3" />)
export const IconPointer = ({ size = 18 }: P) => stroke(size, <path d="M5 3.5l10 5.2-4.4 1.3-1.6 4.5z" />)
export const IconTap = ({ size = 24 }: P) => stroke(size, <><circle cx="10" cy="10" r="8" /><path d="M7.5 6.5l6 3.2-2.6.8-1 2.7z" /></>)
export const IconHand = ({ size = 18 }: P) => stroke(size, (
  <path d="M7 10V5.2a1.2 1.2 0 012.4 0V9m0-4.8a1.2 1.2 0 012.4 0V9m0-3.2a1.2 1.2 0 012.4 0V11c0 3.3-2.2 5.5-5 5.5-2 0-3.2-1-4.3-2.8L3.6 11a1.2 1.2 0 012-1.2L7 11.4" />
))
export const IconUpload = ({ size = 18 }: P) => stroke(size, <path d="M10 13V3.5M6 7.5l4-4 4 4M4 13.5v1.5a1.5 1.5 0 001.5 1.5h9a1.5 1.5 0 001.5-1.5v-1.5" />)
export const IconExpand = ({ size = 16 }: P) => stroke(size, <path d="M11.5 3.5h5v5M8.5 16.5h-5v-5M16.5 3.5L11 9M3.5 16.5L9 11" />)
export const IconSliders = ({ size = 16 }: P) => stroke(size, <path d="M3.5 6h6M13.5 6h3M3.5 14h3M10.5 14h6M11.5 4v4M8.5 12v4" />)
export const IconAgent = ({ size = 22 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden>
    <path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19m-3 7.2a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8m6 0a1.4 1.4 0 1 1 0 2.8 1.4 1.4 0 0 1 0-2.8M8.2 15h7.6a4.2 4.2 0 0 1-7.6 0" />
  </svg>
)
export const IconSpark = ({ size = 16 }: P) => stroke(size, <path d="M10 2.5l1.6 4.4 4.4 1.6-4.4 1.6L10 14.5l-1.6-4.4L4 8.5l4.4-1.6zM15.5 13.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z" />)
export const IconFrame = ({ size = 16 }: P) => stroke(size, <rect x="3" y="5.5" width="14" height="9" rx="1.5" />)
export const IconClock = ({ size = 16 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M10 6v4l2.5 2" /></>)
export const IconEye = ({ size = 16 }: P) => stroke(size, <><path d="M2.5 10s2.8-5 7.5-5 7.5 5 7.5 5-2.8 5-7.5 5-7.5-5-7.5-5z" /><circle cx="10" cy="10" r="2.2" /></>)
export const IconEyeOff = ({ size = 16 }: P) => stroke(size, (
  <path d="M3 3l14 14M8.2 5.3A7.8 7.8 0 0110 5c4.7 0 7.5 5 7.5 5a12 12 0 01-2.3 2.9M12 14.7a7 7 0 01-2 .3c-4.7 0-7.5-5-7.5-5a12.4 12.4 0 012.9-3.3" />
))
export const IconSound = ({ size = 16 }: P) => stroke(size, <path d="M3.5 8v4h3l4 3.5v-11l-4 3.5zM13.5 7.5a3.5 3.5 0 010 5M15.5 5.5a6.3 6.3 0 010 9" />)
export const IconSoundOff = ({ size = 16 }: P) => stroke(size, <path d="M3.5 8v4h3l4 3.5v-11l-4 3.5zM13.5 8l4 4M17.5 8l-4 4" />)
export const IconTransition = ({ size = 16 }: P) => stroke(size, <path d="M3 5h5l4 10h5M3 15h5l1.5-3.7M12 8.7L13.5 5h3.5" />)
export const IconPlay = ({ size = 16 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden><path d="M6 4.5v11l9-5.5z" fill="currentColor" /></svg>
)
export const IconPause = ({ size = 16 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
    <rect x="5.5" y="4.5" width="3" height="11" rx="1" fill="currentColor" />
    <rect x="11.5" y="4.5" width="3" height="11" rx="1" fill="currentColor" />
  </svg>
)
export const IconUndo = ({ size = 16 }: P) => stroke(size, <path d="M7 4.5L3.5 8 7 11.5M3.5 8h8a4.5 4.5 0 010 9H8" />)
export const IconRedo = ({ size = 16 }: P) => stroke(size, <path d="M13 4.5L16.5 8 13 11.5M16.5 8h-8a4.5 4.5 0 000 9H12" />)
export const IconSplit = ({ size = 16 }: P) => stroke(size, <path d="M10 2.5v15M3 6h4.5v8H3M17 6h-4.5v8H17" />)
export const IconTrimLeft = ({ size = 16 }: P) => stroke(size, <path d="M7 3v14M10 6h7v8h-7M3 8l2 2-2 2" />)
export const IconTrimRight = ({ size = 16 }: P) => stroke(size, <path d="M13 3v14M10 6H3v8h7M17 8l-2 2 2 2" />)
export const IconSubtitle = ({ size = 16 }: P) => stroke(size, <><rect x="2.5" y="4" width="15" height="12" rx="2" /><path d="M5.5 12.5h4M11.5 12.5h3M5.5 9.5h2M9.5 9.5h5" /></>)
export const IconMore = ({ size = 16 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
    <circle cx="5" cy="10" r="1.4" fill="currentColor" />
    <circle cx="10" cy="10" r="1.4" fill="currentColor" />
    <circle cx="15" cy="10" r="1.4" fill="currentColor" />
  </svg>
)
export const IconMinus = ({ size = 16 }: P) => stroke(size, <path d="M4 10h12" />)
export const IconTrash = ({ size = 16 }: P) => stroke(size, <path d="M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10" />)
export const IconDownload = ({ size = 16 }: P) => stroke(size, <path d="M10 3.5V13M6 9l4 4 4-4M4 16.5h12" />)
export const IconPanel = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3.5" width="14" height="13" rx="2" /><path d="M8 3.5v13" /></>)
export const IconTidy = ({ size = 16 }: P) => stroke(size, <>
  <rect x="3" y="3.5" width="5.5" height="5.5" rx="1.2" />
  <rect x="11.5" y="3.5" width="5.5" height="5.5" rx="1.2" />
  <rect x="3" y="11" width="5.5" height="5.5" rx="1.2" />
  <rect x="11.5" y="11" width="5.5" height="5.5" rx="1.2" />
</>)
export const IconMap = ({ size = 16 }: P) => stroke(size, <><path d="M3 5.5l4.5-2 5 2 4.5-2v11l-4.5 2-5-2-4.5 2z" /><path d="M7.5 3.5v11M12.5 5.5v11" /></>)
export const IconLinks = ({ size = 16 }: P) => stroke(size, <><circle cx="5" cy="6" r="2" /><circle cx="15" cy="14" r="2" /><path d="M7 6c4 0 2 8 6 8" /></>)
export const IconMagnet = ({ size = 16 }: P) => stroke(size, <path d="M5 3.5v6a5 5 0 0010 0v-6h-3.5v6a1.5 1.5 0 01-3 0v-6zM5 7h3.5M11.5 7H15" />)
export const IconKeyboard = ({ size = 18 }: P) => stroke(size, <><rect x="2.5" y="5" width="15" height="10" rx="2" /><path d="M5.5 8h1M9.5 8h1M13.5 8h1M6 12h8" /></>)
export const IconHistory = ({ size = 18 }: P) => stroke(size, <><path d="M3.5 10a6.5 6.5 0 102-4.7M3.5 3.5v3h3" /><path d="M10 6.5V10l2.5 1.5" /></>)
const IconGroup = ({ size = 18 }: P) => stroke(size, (
  <>
    <rect x="2.5" y="3.5" width="15" height="13" rx="2" strokeDasharray="2.5 2" />
    <rect x="5.5" y="7" width="4" height="4" rx="1" />
    <rect x="11" y="9" width="4" height="4" rx="1" />
  </>
))
export const IconWand = ({ size = 18 }: P) => stroke(size, <path d="M4 16l8.5-8.5M11 6l1.5 1.5M14.5 2.5v2M13.5 3.5h2M16.5 7v2M15.5 8h2M8.5 3v1.5M7.75 3.75h1.5" />)
export const IconLink = ({ size = 16 }: P) => stroke(size, <path d="M8.5 11.5l3-3M7 9.5l-1.8 1.8a2.5 2.5 0 003.5 3.5L10.5 13M13 10.5l1.8-1.8a2.5 2.5 0 00-3.5-3.5L9.5 7" />)
export const IconScissors = ({ size = 18 }: P) => stroke(size, <><circle cx="5.5" cy="5.5" r="2" /><circle cx="5.5" cy="14.5" r="2" /><path d="M7.3 6.5L16 14M7.3 13.5L16 6" /></>)
export const IconFlow = ({ size = 16 }: P) => stroke(size, <><circle cx="5" cy="5" r="2" /><circle cx="15" cy="15" r="2" /><path d="M7 5h3a3 3 0 013 3v4.5" /></>)
export const IconBoard = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3.5" width="14" height="13" rx="2" /><path d="M3 9h14M10 9v7.5" /></>)
export const IconGlobe = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M3 10h14M10 3c-2.2 2-3.2 4.4-3.2 7s1 5 3.2 7c2.2-2 3.2-4.4 3.2-7s-1-5-3.2-7z" /></>)
export const IconCheck = ({ size = 14 }: P) => stroke(size, <path d="M4.5 10.5l3.5 3.5 7.5-8" />)
export const IconPerson = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="7" r="3.2" /><path d="M3.5 17c.8-3.4 3.4-5.2 6.5-5.2s5.7 1.8 6.5 5.2" /></>)
export const IconLayers = ({ size = 18 }: P) => stroke(size, <path d="M10 3l7 3.8-7 3.8-7-3.8zM3 10.2l7 3.8 7-3.8M3 13.6l7 3.8 7-3.8" />)
export const IconBrush = ({ size = 16 }: P) => stroke(size, <path d="M15.5 3.5l1 1-7 7-1.8-.2-.2-1.8zM7.5 11.5c-2 0-3 1.2-3 2.8 0 1-.8 1.7-1.5 2.2 3 .4 5.5-.6 5.8-3.2" />)
export const IconLogo = ({ size = 22 }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden>
    <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="2" />
    <circle cx="12" cy="7.5" r="1.8" fill="currentColor" />
    <circle cx="7.5" cy="12" r="1.8" fill="currentColor" />
    <circle cx="16.5" cy="12" r="1.8" fill="currentColor" />
    <circle cx="12" cy="16.5" r="1.8" fill="currentColor" />
  </svg>
)

export const IconScript = ({ size = 18 }: P) => stroke(size, <><path d="M5 2.5h7l3.5 3.5v11.5H5z" /><path d="M12 2.5V6h3.5M7.5 9.5h5M7.5 12.5h5M7.5 15h3" /></>)
export const IconLines = ({ size = 18 }: P) => stroke(size, <path d="M4 5h12M4 8.5h12M4 12h12M4 15.5h7" />)
export const IconDrag = ({ size = 14 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>{[6, 10, 14].flatMap((y) => [7.5, 12.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.2" fill="currentColor" />))}</svg>
)

export const IconChat = ({ size = 14 }: P) => stroke(size, <path d="M16.5 10.5V5a1.5 1.5 0 00-1.5-1.5H5A1.5 1.5 0 003.5 5v11.5l3-3h4M15 13v5M12.5 15.5h5" />)
export const IconGrip = ({ size = 14 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" fill="currentColor" aria-hidden>
    <circle cx="7.5" cy="5" r="1.3" /><circle cx="12.5" cy="5" r="1.3" />
    <circle cx="7.5" cy="10" r="1.3" /><circle cx="12.5" cy="10" r="1.3" />
    <circle cx="7.5" cy="15" r="1.3" /><circle cx="12.5" cy="15" r="1.3" />
  </svg>
)
export const IconBack = ({ size = 16 }: P) => stroke(size, <path d="M12 5l-5 5 5 5" />)
export const IconCopy = ({ size = 16 }: P) => stroke(size, (
  <>
    <rect x="7" y="7" width="9.5" height="9.5" rx="2" />
    <path d="M13 7V5a1.5 1.5 0 00-1.5-1.5h-6A1.5 1.5 0 004 5v6.5A1.5 1.5 0 005.5 13H7" />
  </>
))
export const IconBullets = ({ size = 16 }: P) => stroke(size, <path d="M8 5.5h8.5M8 10h8.5M8 14.5h8.5M4 5.5h.5M4 10h.5M4 14.5h.5" />)
export const IconNumbers = ({ size = 16 }: P) => stroke(size, (
  <path d="M8.5 5.5h8M8.5 10h8M8.5 14.5h8M3.5 4.5l1-.8v3.6M3.3 9.4a1 1 0 011.9.3c0 .8-2 1.5-2 2.3h2.2M3.4 13.3h1.8l-1 1.2a.9.9 0 11-.8 1.4" />
))
export const IconNoColor = ({ size = 16 }: P) => stroke(size, <><circle cx="10" cy="10" r="6.5" /><path d="M5.5 14.5l9-9" /></>)
export const IconPilcrow = ({ size = 16 }: P) => stroke(size, <path d="M15 3.5H8.5a3.5 3.5 0 000 7H10M10 3.5v13M13 3.5v13" />)
export const IconDirector3d = ({ size = 18 }: P) => stroke(size, (
  <>
    <path d="M10 10.5V3.5M10 10.5l-6 3.5M10 10.5l6 3.5" />
    <circle cx="10" cy="10.5" r="1.6" />
    <path d="M8 5.2l2-1.7 2 1.7M4.2 11.6l-.2 2.4 2.4.6M15.8 11.6l.2 2.4-2.4.6" />
  </>
))

export const KIND_ICONS ={ text: IconText, image: IconImage, video: IconVideo, audio: IconAudio, group: IconGroup, script: IconScript, director3d: IconDirector3d, memo: IconLink, style: IconBrush }
export const IconSearch = ({ size = 16 }: P) => stroke(size, <><circle cx="9" cy="9" r="5.5" /><path d="M13 13l3.5 3.5" /></>)
export const IconRotate = ({ size = 16 }: P) => stroke(size, <path d="M15.5 10a5.5 5.5 0 11-1.6-3.9M15.5 3.5v3h-3" />)
export const IconAspect = ({ size = 18 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M3 11h6v6" /></>)
export const IconCircle = ({ size = 18 }: P) => stroke(size, <circle cx="10" cy="10" r="6.5" />)
export const IconRefresh = ({ size = 16 }: P) => stroke(size, <path d="M16 10a6 6 0 11-1.8-4.3M16 3.5v3.2h-3.2" />)
export const IconArrow = ({ size = 16 }: P) => stroke(size, <path d="M4 16L16 4M9 4h7v7" />)
export const IconType = ({ size = 16 }: P) => stroke(size, <path d="M4 5V3.5h12V5M10 3.5v13M7.5 16.5h5" />)
export const IconPencil = ({ size = 18 }: P) => stroke(size, <path d="M12.5 4.5l3 3L7 16H4v-3zM11 6l3 3" />)
export const IconMic = ({ size = 16 }: P) => stroke(size, <><rect x="7.5" y="2.5" width="5" height="9" rx="2.5" /><path d="M4.5 9.5a5.5 5.5 0 0011 0M10 15v2.5" /></>)
export const IconCube = ({ size = 16 }: P) => stroke(size, <><path d="M10 2.5l6.5 3.7v7.6L10 17.5l-6.5-3.7V6.2z" /><path d="M3.5 6.2L10 10l6.5-3.8M10 10v7.5" /></>)
export const IconShot = ({ size = 18 }: P) => stroke(size, (
  <>
    <path d="M3 7.5a1.5 1.5 0 011.5-1.5h2l1.3-2h4.4l1.3 2h2A1.5 1.5 0 0117 7.5v7a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 013 14.5z" />
    <circle cx="10" cy="10.5" r="2.8" />
  </>
))
export const IconFilm = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M6.5 4v12M13.5 4v12M3 8h3.5M3 12h3.5M13.5 8H17M13.5 12H17" /></>)
export const IconLocate = ({ size = 14 }: P) => stroke(size, <><circle cx="10" cy="10" r="5" /><path d="M10 2.5v3M10 14.5v3M2.5 10h3M14.5 10h3" /></>)
export const IconHelp = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M8 8a2 2 0 113 1.7c-.6.4-1 .8-1 1.6M10 13.8v.2" /></>)
export const IconGrid = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="2" /><path d="M7.7 3v14M12.3 3v14M3 7.7h14M3 12.3h14" /></>)
export const IconCollapse = ({ size = 16 }: P) => stroke(size, <path d="M16.5 3.5L12 8M12 4v4h4M3.5 16.5L8 12M8 16v-4H4" />)
export const IconDropper = ({ size = 18 }: P) => stroke(size, <path d="M13 3.5l3.5 3.5-2 2-3.5-3.5zM11.8 6.8L5 13.6V15h1.4l6.8-6.8M4 16l1-1" />)
export const IconMouse = ({ size = 22, wheel = false }: P & { wheel?: boolean }) => stroke(size, (
  <>
    <rect x="5.5" y="2.5" width="9" height="15" rx="4.5" />
    <path d={wheel ? 'M10 5v3.5' : 'M10 2.5v5.5M5.5 8h9'} strokeWidth={wheel ? 2 : 1.5} />
  </>
))
