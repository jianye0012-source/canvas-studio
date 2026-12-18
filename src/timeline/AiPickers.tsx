import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { Options, OptionSlider } from '../generation/ui/Options'
import { IconAudio, IconChevron, IconFilm, IconFrame, IconMic, IconScissors, IconScript } from '../ui/icons'
import { Popover } from '../ui/Popover'
import { AI_MODES, AI_RATIOS, AI_RESOLUTIONS, cutSize, MAX_DURATION, ratioLabel, summary, type AiEditParams, type AiMode } from './aiModes'
import { currentOutput, upstream, type ReelNode } from '../canvas/store'
import { mediaInfo } from '../platform/mediaInfo'

export const MODE_ICONS: Record<AiMode, typeof IconAudio> = { free: IconScissors, trailer: IconFilm, cutdown: IconFrame, interview: IconMic, musicCut: IconAudio, voiceover: IconScript }

export function AiModePicker({ value, disabled, onPick }: { value: AiMode; disabled: boolean; onPick: (mode: AiMode) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const Icon = MODE_ICONS[value]
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} disabled={disabled} onClick={() => setOpen(!open)}>
        <Icon size={16} />{t(`aiEdit.mode.${value}`)}<IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-mode-menu cr-ai-modes">
        <div className="cr-mode-title">{t('aiEdit.modeTitle')}</div>
        {AI_MODES.map(({ id }) => {
          const ItemIcon = MODE_ICONS[id]
          return (
            <button key={id} className={id === value ? 'is-active' : ''} onClick={() => { onPick(id); setOpen(false) }}>
              <ItemIcon size={16} />
              <span><b>{t(`aiEdit.mode.${id}`)}</b><small>{t(`aiEdit.modeHint.${id}`)}</small></span>
            </button>
          )
        })}
      </Popover>
    </>
  )
}

/** The sizes of the clips connected to a node, read from the files. */
function useSourceSizes(node: ReelNode): [number, number][] {
  const srcs = upstream(node.id).filter((n) => n.type === 'video').map(currentOutput).filter((s): s is string => !!s)
  const key = srcs.join('|')
  const [sizes, setSizes] = useState<[number, number][]>([])
  useEffect(() => {
    let on = true
    void Promise.all(srcs.map((s) => mediaInfo(s).then((m): [number, number] => [m.width, m.height], () => [0, 0] as [number, number]))).then((all) => { if (on) setSizes(all) })
    return () => { on = false }
  }, [key])
  return sizes
}

export function AiParamsPicker({ node, params, disabled, onChange }: { node: ReelNode; params: AiEditParams; disabled: boolean; onChange: (p: Partial<AiEditParams>) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const size = cutSize(params, useSourceSizes(node))
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} disabled={disabled} onClick={() => setOpen(!open)}>
        <IconFrame />{summary(params, size)}<IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-settings">
        <Options title={t('aiEdit.ratio')} values={AI_RATIOS} value={params.ratio} label={ratioLabel} onPick={(ratio) => onChange({ ratio })} grid />
        <OptionSlider title={t('aiEdit.length')} min={0} max={MAX_DURATION} step={1} value={params.duration} unit="s" onChange={(duration) => onChange({ duration })} />
        <Options title={t('aiEdit.resolution')} values={AI_RESOLUTIONS} value={params.resolution} label={(v) => v} onPick={(resolution) => onChange({ resolution })} />
        <Options title={t('aiEdit.fit')} values={['cover', 'contain'] as const} value={params.fit ?? 'cover'} label={(v) => t(`aiEdit.fit.${v}`)} onPick={(fit) => onChange({ fit })} />
        {size && <small className="cr-long-note">{t('aiEdit.realSize', size.join('×'))}</small>}
      </Popover>
    </>
  )
}
