import { stroke } from '../../../ui/icons'

type P = { size?: number }

export const IconOpening = ({ size = 16 }: P) => stroke(size, <><rect x="2.5" y="4" width="15" height="12" rx="2" /><path d="M6.5 8h7M10 8v5M2.5 7h2M15.5 7h2M2.5 13h2M15.5 13h2" /></>)
export const IconAudioSplit = ({ size = 16 }: P) => stroke(size, <path d="M3 9v2M5.5 7v6M8 5v10M12 6v8M14.5 8v4M17 9.5v1M10 2.5v15" />)
