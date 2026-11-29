import { stroke } from '../../ui/icons'

type P = { size?: number }

export const IconTitle = ({ size = 18 }: P) => stroke(size, <path d="M4 5.5V4h12v1.5M10 4v12M7.5 16h5" />)
export const IconMotion = ({ size = 18 }: P) => stroke(size, <><path d="M7 4.5l9 5.5-9 5.5z" /><path d="M2.5 7h2M2 10h2.5M2.5 13h2" /></>)
export const IconReplace = ({ size = 18 }: P) => stroke(size, <><path d="M4 8a6 6 0 0 1 10.6-3.4L16 6M16 3v3h-3" /><path d="M16 12a6 6 0 0 1-10.6 3.4L4 14M4 17v-3h3" /></>)
export const IconRecapture = ({ size = 18 }: P) => stroke(size, <><rect x="3" y="5" width="14" height="10" rx="2" /><path d="M7 5v10M13 5v10" /></>)
export const IconFilm = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="4" width="14" height="12" rx="2" /><path d="M3 8h14M3 12h14M7 4v4M13 4v4M7 12v4M13 12v4" /></>)
export const IconRename = ({ size = 18 }: P) => stroke(size, <><path d="M4 6h12M4 10h7M4 14h5" /><path d="M14 11l2.5 2.5L13 17h-2.5v-2.5z" /></>)
export const IconToCanvas = ({ size = 20 }: P) => stroke(size, <><rect x="3" y="3" width="14" height="14" rx="3" /><path d="M10 7v6M7 10h6" /></>)
export const IconAddText = ({ size = 20 }: P) => stroke(size, <><path d="M4 6V4.5h9V6M8.5 4.5V15M6.5 15h4" /><path d="M15 11v5M12.5 13.5h5" /></>)
export const IconSeparate = ({ size = 20 }: P) => stroke(size, <><rect x="3" y="3" width="9" height="9" rx="1.5" /><rect x="8" y="8" width="9" height="9" rx="1.5" /></>)
export const IconAdjust = ({ size = 20 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M10 3v14M10 6.5l4.9-1.6M10 10h7M10 13.5l4.9 1.6" /></>)
export const IconSelect = ({ size = 20 }: P) => stroke(size, <path d="M5 3.5l10 5.5-4.5 1.2L8.3 15z" />)
export const IconRotate = ({ size = 18 }: P) => stroke(size, <><path d="M4.5 9a6 6 0 0 1 10.3-3.6L16.5 7M16.5 4v3h-3" /><rect x="6" y="10" width="6" height="6" rx="1" /></>)
export const IconFlipH = ({ size = 18 }: P) => stroke(size, <path d="M10 2.5v15M7.5 6.5L3 10l4.5 3.5zM12.5 6.5L17 10l-4.5 3.5z" />)
export const IconFlipV = ({ size = 18 }: P) => stroke(size, <path d="M2.5 10h15M6.5 7.5L10 3l3.5 4.5zM6.5 12.5L10 17l3.5-4.5z" />)
export const IconDropper = ({ size = 18 }: P) => stroke(size, <path d="M13 3.5l3.5 3.5-2 2-3.5-3.5zM11.8 6.8L5 13.6V15h1.4l6.8-6.8M4 16l1-1" />)
export const IconSpacing = ({ size = 18 }: P) => stroke(size, <><path d="M3 4v12M17 4v12" /><path d="M7 14l3-8 3 8M8.2 11h3.6" /></>)
export const IconLineHeight = ({ size = 16 }: P) => stroke(size, <path d="M4 5l2-2 2 2M4 15l2 2 2-2M6 3v14M11 6h6M11 10h6M11 14h6" />)
export const IconLetterSpacing = ({ size = 16 }: P) => stroke(size, <path d="M3 17h14M5 15l-2 2 2 2M15 15l2 2-2 2M6.5 12l3.5-9 3.5 9M7.8 9h4.4" />)
export const IconWarn = ({ size = 48 }: P) => stroke(size, <><circle cx="10" cy="10" r="7.5" /><path d="M10 6v5M10 13.8v.2" /></>)
