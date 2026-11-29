import { stroke } from '../../ui/icons'

type P = { size?: number }

export const IconFile = ({ size = 14 }: P) => stroke(size, <><path d="M5.5 2.5h6l3.5 3.5v11.5h-9.5z" /><path d="M11.5 2.5V6H15" /></>)
