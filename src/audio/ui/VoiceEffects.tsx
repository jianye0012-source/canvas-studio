import { t } from '../../platform/i18n'
import type { SpeechSettings } from '../../generation/settings'
import { SOUND_EFFECTS } from '../speech'
import { Options, OptionSlider } from '../../generation/ui/Options'
import '../../styles/audio.css'

const KNOBS = ['pitch', 'intensity', 'timbre'] as const

export function VoiceEffects({ s, set }: { s: SpeechSettings; set: (part: Partial<SpeechSettings>) => void }) {
  const modify = s.modify ?? [0, 0, 0]
  return (
    <>
      <h3 className="cr-set-group">{t('vfx.group')}</h3>
      {KNOBS.map((k, i) => (
        <OptionSlider
          key={k}
          title={t(`vfx.${k}`)}
          tip={t(`vfx.${k}Tip`)}
          min={-100}
          max={100}
          step={1}
          value={modify[i]}
          unit=""
          onChange={(v) => set({ modify: modify.map((m, j) => (j === i ? v : m)) as SpeechSettings['modify'] })}
        />
      ))}
      <Options title={t('vfx.effect')} values={SOUND_EFFECTS} value={s.soundEffect ?? 'none'} label={(v) => t(`vfx.effect.${v}`)} onPick={(soundEffect) => set({ soundEffect })} />
    </>
  )
}
