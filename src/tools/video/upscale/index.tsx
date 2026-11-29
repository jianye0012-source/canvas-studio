import { useReel, type ReelNode } from '../../../canvas/store'
import { t } from '../../../platform/i18n'
import type { ToolOps } from '../../ops'
import { IconHd } from '../../ui/icons'
import type { ToolDef } from '../../ui/tools'
import op from './op'
import { label } from '../../../canvas/derive'

const MAX_SECONDS = 600
const TARGETS: [string, number][] = [['1080p', 1920], ['2K', 2560], ['4K', 3840]]

function SizeCard({ node }: { node: ReelNode }) {
  const patch = useReel((s) => s.patch)
  const current = node.data.op as ToolOps['videoUpscale']
  return (
    <>
      <h4>{t('opc.resolution')}</h4>
      <div className="cr-tp-chips">
        {TARGETS.map(([label, long]) => (
          <button key={label} className={long === current.long ? 'is-active' : ''} onClick={() => patch(node.id, { op: { type: 'videoUpscale', long } })}>
            {label}
          </button>
        ))}
      </div>
    </>
  )
}

export default {
  op,
  card: SizeCard,
  entries: [{
    bar: 'video', slot: 'enhance', order: 0,
    item: (c) => (c.meta[2] <= MAX_SECONDS ? { icon: <IconHd />, label: t('tools.upscale'), act: () => c.derive({ type: 'videoUpscale', long: 2560 }, label('tools.upscale')) } : null),
  }],
} satisfies ToolDef
