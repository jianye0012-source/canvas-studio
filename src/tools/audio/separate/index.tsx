import { sfxMissing, stemMissing } from '../../../generation/models'
import { stemName } from '../../../audio/sfx'
import { t } from '../../../platform/i18n'
import { block, silent } from '../../ui/items'
import { part } from '../../ui/part'
import type { BarCtx, Entry, ToolDef } from '../../ui/tools'
import op from './op'

const MAX_VOCAL = 180
const STEMS = ['vocals', 'instrumental'] as const

const noVocal = (c: BarCtx) => silent(c) ?? (c.meta[2] > MAX_VOCAL ? t('pav.vocalTooLong') : undefined)

const fromVideo = STEMS.map((stem, i): Entry => ({
  bar: 'video', slot: 'extract', order: 1 + i,
  item: (c) => ({
    label: t(`tb.stem.${stem}`), ...block(noVocal(c) ?? stemMissing()),
    act: () => void c.derive({ type: 'separate', stem }, stemName(stem, c.node.data.name), true),
  }),
}))

const fromAudio = STEMS.map((stem, i): Entry => ({
  bar: 'audio', slot: 'stem', order: i,
  item: (c) => ({ label: t(`tb.stem.${stem}`), ...block(stemMissing()), act: () => c.derive({ type: 'separate', stem }, stemName(stem, c.node.data.name)) }),
}))

export default {
  op,
  entries: [
    ...fromVideo,
    { bar: 'video', slot: 'extract', order: 3, item: (c) => ({ label: t('tb.stem.sfx'), act: () => c.open('sfx'), ...block(noVocal(c) ?? sfxMissing()) }) },
    ...fromAudio,
    { bar: 'audio', slot: 'stem', order: 2, item: (c) => ({ label: t('tb.stem.sfx'), act: () => c.open('sfx'), ...block(sfxMissing()) }) },
  ],
  modes: { sfx: { panel: part(() => import('../../../audio/ui/SfxPanel').then((m) => m.SfxPanel)) } },
} satisfies ToolDef
