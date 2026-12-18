import { t } from '../../../platform/i18n'
import type { Entry, ToolDef } from '../../ui/tools'
import { gridFor } from '../gridDetect'
import { GridBar, GridLayer, GridPicker, openGrid } from '../ui/GridSplit'

const GRIDS: [number, number][] = [[2, 2], [3, 3], [4, 4], [5, 5]]

export default {
  entries: [
    {
      bar: 'image', slot: 'split', order: -1, vector: true,
      item: (c) => ({ label: t('tb.split.auto'), title: t('tb.split.autoTip'), act: () => void gridFor(c.node, c.src).then(([cols, rows]) => openGrid(c.node.id, cols, rows)) }),
    },
    ...GRIDS.map(([cols, rows], i): Entry => ({
      bar: 'image',
      slot: 'split',
      order: i,
      vector: true,
      item: (c) => ({ label: t('tb.split.n', cols * rows, cols, rows), act: () => openGrid(c.node.id, cols, rows) }),
    })),
    {
      bar: 'image', slot: 'split', order: GRIDS.length, vector: true,
      item: (c) => ({ label: t('tb.split.custom'), act: () => undefined, sub: (close) => <GridPicker onPick={(cols, rows) => { close(); openGrid(c.node.id, cols, rows, false) }} /> }),
    },
  ],
  modes: { split: { bar: GridBar, layer: GridLayer } },
} satisfies ToolDef
