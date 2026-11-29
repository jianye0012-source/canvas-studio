import type { ReactNode } from 'react'

import { IconFilm, IconGrid, IconScript } from '../../ui/icons'
import { IconCapture, IconInpaint, IconNoSubtitle, IconPortrait, IconReshoot, IconSeparate, IconSplitGrid } from './icons'
import { IconAudioSplit } from '../video/ui/mediaIcons'
import type { BarKind } from './tools'

export interface SplitSpec { icon?: ReactNode; label?: string; title?: string; primary?: number; remember?: number }

export type Slot = { slot: string; split?: SplitSpec; icons?: true } | 'sep' | 'tall'

export const LAYOUTS: Record<BarKind, Slot[]> = {
  image: [
    { slot: 'portrait', split: { icon: <IconPortrait />, label: 'tb.portrait' } },
    { slot: 'create' },
    'sep',
    { slot: 'grid', split: { icon: <IconGrid />, label: 'tools.grid' } },
    { slot: 'edit', split: { remember: 0 } },
    { slot: 'more' },
    { slot: 'split', split: { icon: <IconSplitGrid />, label: 'tools.split', primary: -1 } },
    'tall',
    { slot: 'marks', icons: true },
  ],
  video: [
    { slot: 'final', split: { icon: <IconFilm />, label: 'final.make', title: 'final.tip' } },
    { slot: 'enhance' },
    { slot: 'reshoot', split: { icon: <IconReshoot />, label: 'tb.video.reshoot' } },
    { slot: 'breakdown', split: { icon: <IconScript size={16} />, label: 'breakdown.title' } },
    { slot: 'subtitles', split: { icon: <IconNoSubtitle />, label: 'tb.video.subtitles', title: 'pav.subtitleTip' } },
    { slot: 'extract', split: { icon: <IconSeparate />, label: 'tools.extractAudio' } },
    { slot: 'subject', split: { icon: <IconInpaint />, label: 'tools.removeObject', primary: 1 } },
    { slot: 'more' },
    'sep',
    { slot: 'frame', split: { icon: <IconCapture />, title: 'tb.frame.current' } },
  ],
  audio: [
    { slot: 'edit' },
    { slot: 'split', split: { icon: <IconAudioSplit />, label: 'media.split.smart' } },
    { slot: 'stem', split: { icon: <IconSeparate />, label: 'tb.stem.vocals' } },
    { slot: 'voice' },
    'sep',
  ],
}
