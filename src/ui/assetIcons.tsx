import { stroke } from './icons'

type P = { size?: number }

export const IconFolder = ({ size = 18 }: P) => (
  <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden>
    <path d="M2.5 5.5A1.5 1.5 0 014 4h4l1.5 1.8H16a1.5 1.5 0 011.5 1.5v7.7A1.5 1.5 0 0116 16.5H4A1.5 1.5 0 012.5 15z" fill="currentColor" />
  </svg>
)
export const IconListView = ({ size = 16 }: P) => stroke(size, <path d="M7.5 5.5h9M7.5 10h9M7.5 14.5h9M3.5 5.5h1M3.5 10h1M3.5 14.5h1" />)
export const IconLocate = ({ size = 14 }: P) => stroke(size, <><circle cx="10" cy="10" r="5" /><circle cx="10" cy="10" r="1.2" /><path d="M10 2.5V5M10 15v2.5M2.5 10H5M15 10h2.5" /></>)
export const IconCollapseLeft = ({ size = 16 }: P) => stroke(size, <path d="M4 4v12M16 10H8M11 6.5L7.5 10l3.5 3.5" />)
export const IconExpandAll = ({ size = 16 }: P) => stroke(size, <path d="M6 7.5l4-4 4 4M6 12.5l4 4 4-4" />)
export const IconSort = ({ size = 14 }: P) => stroke(size, <path d="M6.5 3.5v13M3.5 13.5l3 3 3-3M11 5.5h5.5M11 10h4M11 14.5h2.5" />)
export const IconCollapseAll = ({ size = 16 }: P) => stroke(size, <path d="M6 3.5l4 4 4-4M6 16.5l4-4 4 4" />)
export const IconMaterials = ({ size = 18 }: P) => stroke(size, (
  <>
    <rect x="3" y="3" width="5.5" height="5.5" rx="1.5" />
    <circle cx="14.25" cy="5.75" r="2.75" />
    <circle cx="5.75" cy="14.25" r="2.75" />
    <path d="M14.25 11.5v5.5M11.5 14.25H17" />
  </>
))
export const IconCharacter = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M6.8 8.5h1.6M11.6 8.5h1.6M7.5 12.5c1.4 1.2 3.6 1.2 5 0" /></>)
export const IconStyleLib = ({ size = 18 }: P) => stroke(size, <path d="M9.5 3L16 6.5v5M3 6.5L9.5 3M3 6.5V13l6.5 3.5M3 6.5L9.5 10l6.5-3.5M9.5 10v6.5M15.5 13.5v4M13.5 15.5h4" />)
export const IconEffectLib = ({ size = 18 }: P) => stroke(size, (
  <>
    <circle cx="10" cy="10" r="7" />
    <path d="M10 3l2.5 7M17 10l-7 2.5M10 17l-2.5-7M3 10l7-2.5M14.9 5.1L9 8M14.9 14.9L12 9M5.1 14.9L11 12M5.1 5.1L8 11" />
  </>
))
export const IconEdit = ({ size = 16 }: P) => stroke(size, <path d="M12.5 4.5l3 3L7 16H4v-3zM11 6l3 3" />)
