import { stroke } from '../ui/icons'

type P = { size?: number }

export const IconCollapse = ({ size = 16 }: P) => stroke(size, <path d="M16.5 3.5L11 9M11 4.5V9h4.5M3.5 16.5L9 11M9 15.5V11H4.5" />)
export const IconFullscreen = ({ size = 16 }: P) => stroke(size, <path d="M3.5 7.5v-4h4M12.5 3.5h4v4M16.5 12.5v4h-4M7.5 16.5h-4v-4" />)
