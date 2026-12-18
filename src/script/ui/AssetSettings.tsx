import { useRef, useState, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { tunable } from '../../generation/generate'
import { QUALITIES, RESOLUTIONS } from '../../generation/models'
import { ModelMenu } from '../../generation/ui/ModelPicker'
import { Options } from '../../generation/ui/Options'
import { assetMissing, assetModels, assetSetup, ASSET_RATIOS, type AssetSetup } from '../assetSetup'
import { IconAspect, IconChevron, IconFrame, IconSliders } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/generation.css'

interface ChipProps { icon: ReactNode; title: string; values: string[]; value: string; label: (v: string) => string; grid?: boolean; onPick: (v: string) => void }

function Chip({ icon, title, values, value, label, grid, onPick }: ChipProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  if (values.length === 1) return <span className="cr-gen-pick" title={title}>{icon}<span className="cr-gen-pick-text">{label(value)}</span></span>
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} title={title} onClick={() => setOpen(!open)}>
        {icon}<span className="cr-gen-pick-text">{label(value)}</span><IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="top" className="cr-settings">
        <Options title={title} values={values} value={value} label={label} grid={grid} onPick={(v) => { onPick(v); setOpen(false) }} />
      </Popover>
    </>
  )
}

export function AssetSettings({ value, onChange }: { value: AssetSetup; onChange: (s: AssetSetup) => void }) {
  const set = (part: Partial<AssetSetup>) => onChange({ ...value, ...part })
  return (
    <div className="cr-p2-setup">
      <ModelMenu list={assetModels()} value={value.model} missing={assetMissing} onPick={(model) => onChange(assetSetup(model))} />
      {tunable(value.model) && (
        <Chip icon={<IconSliders />} title={t('gen.quality')} values={QUALITIES} value={value.quality} label={(q) => t(`quality.${q}`)} onPick={(quality) => set({ quality })} />
      )}
      <Chip icon={<IconAspect size={16} />} title={t('gen.resolution')} values={RESOLUTIONS} value={value.resolution} label={(v) => v} onPick={(resolution) => set({ resolution })} />
      <Chip icon={<IconFrame />} title={t('gen.ratio')} values={ASSET_RATIOS} value={value.ratio} label={(v) => v} grid onPick={(ratio) => set({ ratio })} />
    </div>
  )
}
