import { stroke } from '../../../ui/icons'

type P = { size?: number }

export const IconPoint = ({ size = 16 }: P) => stroke(size, <><path d="M10 17.5s5.5-4.6 5.5-9a5.5 5.5 0 00-11 0c0 4.4 5.5 9 5.5 9z" /><circle cx="10" cy="8.5" r="2" /></>)
export const IconSelectBox = ({ size = 16 }: P) => stroke(size, <rect x="3.5" y="3.5" width="13" height="13" rx="1.5" strokeDasharray="2.6 2.2" />)
export const IconBrush = ({ size = 16 }: P) => stroke(size, <><path d="M16.5 3.5l-7.2 7.8" /><path d="M8.6 10.6c-2 0-3.1 1.4-3.1 3 0 1.3-.8 2.2-2 2.4 1 .9 2.4 1.2 3.8 1 2-.3 3.3-1.8 3.2-3.6z" /></>)
export const IconStrokeWidth = ({ size = 16 }: P) => stroke(size, <><path d="M3 5h14" strokeWidth="1" /><path d="M3 9.5h14" strokeWidth="2" /><path d="M3 15h14" strokeWidth="3" /></>)
export const IconRefImage = ({ size = 18 }: P) => stroke(size, (
  <>
    <path d="M16.5 10v4.5a2 2 0 01-2 2h-9a2 2 0 01-2-2v-9a2 2 0 012-2H10" />
    <path d="M3.5 13.5l3.6-3.4 3 2.8 2-1.8 4.4 3.9" />
    <path d="M15 2.5v5M12.5 5h5" />
  </>
))
export const IconList = ({ size = 16 }: P) => stroke(size, <path d="M7.5 5h9M7.5 10h9M7.5 15h9M3.5 5h.01M3.5 10h.01M3.5 15h.01" />)
