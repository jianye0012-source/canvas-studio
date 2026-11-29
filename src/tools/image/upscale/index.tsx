import { useReel, type ReelNode } from '../../../canvas/store'
import { t } from '../../../platform/i18n'
import type { ToolOps } from '../../ops'
import { IconHd } from '../../ui/icons'
import { block, sizeLimit } from '../../ui/items'
import type { ToolDef } from '../../ui/tools'
import op from './op'
import { label } from '../../../canvas/derive'

const FACTORS: (2 | 4 | 6)[] = [2, 4, 6]

function FactorCard({ node }: { node: ReelNode }) {
  const patch = useReel((s) => s.patch)
  const current = node.data.op as ToolOps['upscale']
  return (
    <>
      <h4>{t('tb.upscale.factor')}</h4>
      <div className="cr-tp-chips">
        {FACTORS.map((f) => <button key={f} className={f === current.factor ? 'is-active' : ''} onClick={() => patch(node.id, { op: { ...current, factor: f } })}>{f}x</button>)}
      </div>
    </>
  )
}

export default {
  op,
  card: FactorCard,
  entries: [{
    bar: 'image', slot: 'edit', order: 0, primary: true,
    item: (c) => ({
      icon: <IconHd />,
      label: t('tools.upscale'),
      ...block(sizeLimit(c.dims, { max: 4096, min: 256, inclusive: true })),
      act: () => c.derive({ type: 'upscale', factor: 2 }, label('tools.upscale')),
    }),
  }],
} satisfies ToolDef
