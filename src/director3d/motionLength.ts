import { VIDEO_DURATIONS } from '../generation/models'

export const motionSeconds = (duration: number) => VIDEO_DURATIONS.filter((d) => d <= duration).at(-1) ?? VIDEO_DURATIONS[0]
