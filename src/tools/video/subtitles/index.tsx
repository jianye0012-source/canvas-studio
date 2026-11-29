import { t } from '../../../platform/i18n'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'
import op from './op'

export default {
  op,
  entries: [
    { bar: 'video', slot: 'subtitles', order: 0, item: (c) => ({ label: t('tb.video.subtitles'), act: () => c.open('subtitleSmart') }) },
    { bar: 'video', slot: 'subtitles', order: 1, item: (c) => ({ label: t('vt.region'), act: () => c.open('subtitleRegion') }) },
  ],
  modes: {
    subtitleSmart: { panel: part(() => import('../ui/VideoEditPanels').then(({ RegionBar }) => ({ node }) => <RegionBar node={node} smart />)) },
    subtitleRegion: {
      panel: part(() => import('../ui/VideoEditPanels').then((m) => m.RegionBar)),
      layer: part(() => import('../ui/RegionLayer').then((m) => m.RegionLayer)),
    },
  },
} satisfies ToolDef
