import { create } from 'zustand'

import { readPref, writePref } from '../platform/gateway/userStore'

const PREF = 'default-resolution'
const VIDEO_PREF = 'default-video-resolution'
const LEVELS = ['1K', '2K', '4K']
export const VIDEO_RESOLUTIONS = ['480p', '720p', '1080p']

/** The resolutions new nodes and tool panels start from: `resolution` for images, `videoResolution` for videos. */
export const useGenDefaults = create<{ resolution: string; videoResolution: string }>(() => ({ resolution: '2K', videoResolution: '720p' }))

export const defaultResolution = () => useGenDefaults.getState().resolution

export const defaultVideoResolution = () => useGenDefaults.getState().videoResolution

export async function loadGenDefaults() {
  const [image, video] = await Promise.all([readPref<string>(PREF, '2K'), readPref<string>(VIDEO_PREF, '720p')])
  useGenDefaults.setState({ resolution: LEVELS.includes(image) ? image : '2K', videoResolution: VIDEO_RESOLUTIONS.includes(video) ? video : '720p' })
}

export function setDefaultResolution(resolution: string) {
  useGenDefaults.setState({ resolution })
  void writePref(PREF, resolution)
}

export function setDefaultVideoResolution(videoResolution: string) {
  useGenDefaults.setState({ videoResolution })
  void writePref(VIDEO_PREF, videoResolution)
}

/** Presets whose result needs a minimum resolution: the panorama is made at 2048×1024 and a 5×5 grid needs room for 25 frames. */
export const RESOLUTION_FLOOR: Record<string, string> = { panorama: '2K', continuous_storyboard_grid_25: '2K' }

export const atLeast = (resolution: string, floor: string | undefined) => (floor && LEVELS.indexOf(resolution) < LEVELS.indexOf(floor) ? floor : resolution)

export const resolutionsFrom = (floor: string | undefined) => (floor ? LEVELS.slice(LEVELS.indexOf(floor)) : LEVELS)
