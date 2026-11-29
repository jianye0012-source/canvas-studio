import { useRef, useState } from 'react'

import { t } from '../../../platform/i18n'
import { AUTO_RATIO } from '../../../generation/models'
import { IconCheck, IconChevron } from '../../../ui/icons'
import { Popover } from '../../../ui/Popover'
import { EDIT_RATIOS, useMask } from './maskEdit'

export const EDIT_RESOLUTIONS = ['1K', '2K', '4K']
export const EDIT_COUNTS = [1, 2, 3, 4]
export const QWEN = '图片编辑模型'
const ERASE_MODELS: ('qwen' | 'lama')[] = ['qwen', 'lama']

export const ratioLabel = (r: string) => (r === AUTO_RATIO ? t('p2.ratio.auto') : r === 'original' ? t('p2.ratio.original') : r === 'custom' ? t('p2.ratio.custom') : r)

export function Choice<T extends string | number>({ values, value, label, onPick }: { values: T[]; value: T; label: (v: T) => string; onPick: (v: T) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className={`cr-gen-pick cr-me-chip${open ? ' is-open' : ''}`} onClick={() => setOpen(!open)}>{label(value)}<IconChevron /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-me-menu">
        {values.map((v) => (
          <button key={v} className={`cr-menu-item${v === value ? ' is-active' : ''}`} onClick={() => { onPick(v); setOpen(false) }}>
            <span>{label(v)}</span>{v === value && <IconCheck size={14} />}
          </button>
        ))}
      </Popover>
    </>
  )
}

export function MaskOptions({ tool }: { tool: 'inpaint' | 'erase' }) {
  const { count, ratio, resolution, model, set } = useMask()
  const pro = tool === 'inpaint' || model === 'qwen'
  return (
    <div className="cr-me-options">
      {tool === 'inpaint'
        ? <button className="cr-gen-pick cr-me-chip" disabled>{QWEN}</button>
        : <Choice values={ERASE_MODELS} value={model} label={(m) => (m === 'qwen' ? QWEN : '快速擦除')} onPick={(m) => set({ model: m })} />}
      <Choice values={tool === 'inpaint' ? [AUTO_RATIO, ...EDIT_RATIOS] : EDIT_RATIOS} value={ratio} label={ratioLabel} onPick={(r) => set({ ratio: r })} />
      {pro && <Choice values={EDIT_RESOLUTIONS} value={resolution} label={(r) => r} onPick={(r) => set({ resolution: r })} />}
      <Choice values={EDIT_COUNTS} value={count} label={(n) => t('me.countN', n)} onPick={(n) => set({ count: n })} />
    </div>
  )
}
