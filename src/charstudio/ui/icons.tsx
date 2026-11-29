import { stroke } from '../../ui/icons'

type P = { size?: number }

export const IconFace = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="10" r="7" /><path d="M7.5 8.5h.01M12.5 8.5h.01M7.3 12.3c1.5 1.4 3.9 1.4 5.4 0" /></>)
export const IconFeatures = ({ size = 18 }: P) => stroke(size, (
  <>
    <path d="M10 3c3.9 0 7 3.1 7 7s-3.1 7-7 7-7-3.1-7-7" />
    <path d="M3 10c0-2 .8-3.8 2-5" />
    <circle cx="12.5" cy="12" r=".8" />
    <path d="M6.5 8.5l2 1" />
  </>
))
export const IconBody = ({ size = 18 }: P) => stroke(size, <path d="M8.5 3c-.8 2 .2 4-1.5 6.5S6 14 7 17M11.5 3c.8 2-.2 4 1.5 6.5S14 14 13 17M3.5 8.5l2 1.5-2 1.5M16.5 8.5l-2 1.5 2 1.5" />)
export const IconStyling = ({ size = 18 }: P) => stroke(size, <path d="M10 3.5a1.8 1.8 0 011.8 1.8c0 1.4-1.8 1.7-1.8 3.2M10 8.5l7 6v1.5H3V14.5zM6.5 13.5h7" />)
export const IconVoice = ({ size = 18 }: P) => stroke(size, <path d="M3 10h2l2-5 3 10 3-8 2 3h2" />)
export const IconCompare = ({ size = 16 }: P) => stroke(size, <><rect x="3" y="3.5" width="14" height="13" rx="2" /><path d="M10 2v16" /></>)
export const IconHalfBody = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="7" r="3" /><path d="M4 16.5c.7-3 3.2-4.8 6-4.8s5.3 1.8 6 4.8" /></>)
export const IconFullBody = ({ size = 18 }: P) => stroke(size, <><circle cx="10" cy="3.8" r="1.8" /><path d="M10 6.5v6M6.5 8.5l3.5-1 3.5 1M8 17.5l2-5 2 5" /></>)
