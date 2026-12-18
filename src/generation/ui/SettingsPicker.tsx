import { useRef, useState } from 'react'

import { controlOf, tunable } from '../generate'
import { t } from '../../platform/i18n'
import {
  AUDIO_DURATIONS,
  AUTO_RATIO,
  BACKGROUNDS,
  isClone,
  COUNTS,
  durationsOf,
  IMAGE_RATIOS,
  likeOf,
  missingIn,
  QUALITIES,
  RESOLUTIONS,
  SFX_DURATIONS,
  isSpeech,
  VIDEO_COUNTS,
  VIDEO_RATIOS,
  type MediaKind,
} from '../models'
import { KEYFRAME_TOTAL } from '../keyframes'
import { RESOLUTION_FLOOR, resolutionsFrom, VIDEO_RESOLUTIONS } from '../defaults'
import { presetOf } from './PresetPicker'
import { activeShots, shotsTotal } from '../shots'
import type { AudioSettings, ImageSettings, Settings, VideoSettings } from '../settings'
import { LONG_RANGE } from '../longVideo'
import { rememberUse } from '../lastUsed'
import { videoResolution } from '../size'
import { PITCH, VOICE_FX } from '../../audio/speech'
import { currentOutput, upstream, useReel, type NodeOf } from '../../canvas/store'
import { IconChevron, IconClock, IconFrame } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { Options, OptionSlider } from './Options'
import { VoiceEffects } from '../../audio/ui/VoiceEffects'

const quality = (q: string) => t(`quality.${q}`)
const ratioLabel = (r: string) => (r === AUTO_RATIO ? t('gen.ratioAuto') : r)

type Setter<S> = (part: Partial<S>) => void

function videoSummary(s: VideoSettings): string {
  const resolution = s.size ? s.size.join('×') : videoResolution(s.resolution).toUpperCase()
  if (s.mode === 'long' || s.mode === 'keyframes') return [ratioLabel(s.ratio), resolution, quality(s.quality), `${s.duration}s`].join(' · ')
  const shots = activeShots(s.shots, s.mode ?? 'text')
  return [ratioLabel(s.ratio), resolution, quality(s.quality), `${shots.length ? shotsTotal(shots) : s.duration}s`, t('gen.videoCountN', s.count)].filter(Boolean).join(' · ')
}

function summary(node: NodeOf<MediaKind>): string {
  if (node.type === 'audio') {
    const s = node.data.settings
    return isSpeech(node.data.model) ? `${(s.speed ?? 1).toFixed(2)}x` : `${s.duration}s`
  }
  if (node.type === 'video') return videoSummary(node.data.settings)
  const s = node.data.settings
  if (node.data.op?.type === 'scene') return [s.ratio, s.resolution].join(' · ')
  const size = s.size ? s.size.join('×') : s.ratio
  return [size, tunable(node.data.model) && quality(s.quality), !s.size && s.resolution, t('gen.countN', s.count)].filter(Boolean).join(' · ')
}

function ImageOptions({ node, s, set }: { node: NodeOf<'image'>; s: ImageSettings; set: Setter<ImageSettings> }) {
  const preset = presetOf(node.data.op)
  const floor = preset ? RESOLUTION_FLOOR[preset] : undefined
  return (
    <>
      {tunable(node.data.model) && <Options title={t('gen.quality')} values={QUALITIES} value={s.quality} label={quality} onPick={(quality) => set({ quality })} />}
      <Options title={t('gen.resolution')} values={floor ? resolutionsFrom(floor) : RESOLUTIONS} value={s.resolution} label={(v) => v} onPick={(resolution) => set({ resolution })} />
      {floor && <small className="cr-long-note">{t('preset.floor', floor)}</small>}
      <Options title={t('gen.background')} values={BACKGROUNDS} value={s.background ?? 'auto'} label={(v) => t(`gen.background.${v}`)} onPick={(background) => set({ background })} />
      <Options title={t('gen.ratio')} values={IMAGE_RATIOS} value={s.ratio} label={(v) => v} onPick={(ratio) => set({ ratio })} grid />
      <Options title={t('gen.count')} values={COUNTS} value={s.count} label={(v) => t('gen.countN', v)} onPick={(count) => set({ count })} />
    </>
  )
}

function Duration({ s, min, max, set }: { s: VideoSettings; min: number; max: number; set: Setter<VideoSettings> }) {
  const shots = activeShots(s.shots, s.mode ?? 'text')
  if (s.mode === 'keyframes') {
    const { min: lo, max: hi } = KEYFRAME_TOTAL
    return <OptionSlider title={t('gen.videoDuration')} min={lo} max={hi} step={0.5} value={Math.min(hi, Math.max(lo, s.duration))} unit="s" onChange={(duration) => set({ duration })} />
  }
  if (shots.length > 1) {
    return <section><h4>{t('gen.videoDuration')}</h4><small className="cr-long-note">{t('multishot.fromShots', shotsTotal(shots))}</small></section>
  }
  return <OptionSlider title={t('gen.videoDuration')} min={min} max={max} step={1} value={Math.min(max, Math.max(min, s.duration))} unit="s" onChange={(duration) => set({ duration })} />
}

/** How firmly a connected depth or pose video steers the video. */
function ControlStrength({ node, s, set }: { node: NodeOf<'video'>; s: VideoSettings; set: Setter<VideoSettings> }) {
  if (!controlOf(node)) return null
  return <OptionSlider title={t('gen.controlStrength')} min={0.1} max={1} step={0.05} value={s.controlStrength ?? 1} unit="" onChange={(controlStrength) => set({ controlStrength })} />
}

function VideoOptions({ node, s, set }: { node: NodeOf<'video'>; s: VideoSettings; set: Setter<VideoSettings> }) {
  const [min, max] = durationsOf(node.data.model)
  const frame = s.mode !== 'text' && upstream(node.id).some((n) => n.type === 'image' && currentOutput(n))
  const ratios = s.mode === 'image' || s.mode === 'frames' || s.mode === 'keyframes'
    ? [AUTO_RATIO]
    : frame || s.mode === 'long' ? [AUTO_RATIO, ...VIDEO_RATIOS] : VIDEO_RATIOS
  const single = s.mode === 'long' || s.mode === 'keyframes'
  return (
    <>
      <Options title={t('gen.ratio')} values={ratios} value={s.ratio} label={ratioLabel} onPick={(ratio) => set({ ratio })} grid />
      <Options title={t('gen.speed')} values={['fast', 'standard']} value={s.quality} label={quality} onPick={(quality) => set({ quality })} />
      <Options
        title={t('gen.resolution')}
        values={VIDEO_RESOLUTIONS}
        value={s.size ? '' : videoResolution(s.resolution)}
        label={(v) => v.toUpperCase()}
        onPick={(resolution) => set({ resolution, size: undefined })}
      />
      {s.mode === 'long'
        ? (
          <>
            <OptionSlider
              title={t('gen.videoDuration')}
              min={LONG_RANGE.min}
              max={LONG_RANGE.max}
              step={1}
              value={Math.min(LONG_RANGE.max, Math.max(LONG_RANGE.min, s.duration))}
              unit="s"
              onChange={(duration) => set({ duration })}
            />
            <small className="cr-long-note">{t('long.note')}</small>
            <Options
              title={t('long.onePass')}
              values={['off', 'on']}
              value={s.onePass ? 'on' : 'off'}
              label={(v) => t(`long.onePass.${v}`)}
              onPick={(v) => set({ onePass: v === 'on' })}
            />
            <small className="cr-long-note">{t('long.onePassTip')}</small>
          </>
        )
        : <Duration s={s} min={min} max={max} set={set} />}
      {!single && <Options title={t('gen.count')} values={VIDEO_COUNTS} value={s.count} label={(v) => t('gen.videoCountN', v)} onPick={(count) => set({ count })} />}
      <ControlStrength node={node} s={s} set={set} />
    </>
  )
}

function AudioOptions({ node, s, set }: { node: NodeOf<'audio'>; s: AudioSettings; set: Setter<AudioSettings> }) {
  if (isSpeech(node.data.model)) {
    const fx = !missingIn(VOICE_FX).length
    return (
      <>
        {fx && <h3 className="cr-set-group">{t('vfx.basic')}</h3>}
        <OptionSlider title={t('gen.speechSpeed')} min={0.5} max={2} step={0.01} value={s.speed ?? 1} unit="x" onChange={(speed) => set({ speed })} />
        {!missingIn(PITCH).length && <OptionSlider title={t('tone.pitch')} min={-12} max={12} step={1} value={s.pitch ?? 0} unit={t('tone.semitones')} onChange={(pitch) => set({ pitch })} />}
        <OptionSlider title={t('pav.volume')} min={0.1} max={10} step={0.1} value={s.volume ?? 1} unit="x" onChange={(volume) => set({ volume })} />
        {isClone(node.data.model) && (
          <OptionSlider
            title={t('tone.stability')}
            min={0}
            max={100}
            step={5}
            value={Math.round((s.stability ?? 0.5) * 100)}
            unit="%"
            onChange={(v) => set({ stability: v / 100 })}
          />
        )}
        {fx && <VoiceEffects s={s} set={set} />}
      </>
    )
  }
  return (
    <>
      {likeOf(node.data.model) === '@sfx'
        ? <Options title={t('gen.duration')} values={SFX_DURATIONS} value={s.duration} label={(v) => `${v}s`} onPick={(duration) => set({ duration })} />
        : (
          <Options
            title={t('pav.musicLength')}
            values={AUDIO_DURATIONS}
            value={s.duration}
            label={(v) => (v < 60 ? t('pav.seconds', v) : t('long.minutes', v / 60))}
            onPick={(duration) => set({ duration })}
          />
        )}
      {likeOf(node.data.model) === '@music' && (
        <section>
          <h4>{t('gen.lyrics')}</h4>
          <textarea className="cr-gen-lyrics" value={s.lyrics ?? ''} placeholder={t('gen.lyricsPlaceholder')} onChange={(e) => set({ lyrics: e.target.value })} />
        </section>
      )}
    </>
  )
}

function SceneOptions({ s, set }: { s: ImageSettings; set: Setter<ImageSettings> }) {
  return (
    <>
      <Options title={t('gen.resolution')} values={RESOLUTIONS} value={s.resolution} label={(v) => v} onPick={(resolution) => set({ resolution })} />
      <Options title={t('gen.ratio')} values={[s.ratio]} value={s.ratio} label={(v) => v} onPick={() => {}} grid />
    </>
  )
}

export function SettingsPicker({ node }: { node: NodeOf<MediaKind> }) {
  const patch = useReel((s) => s.patch)
  useReel((s) => s.edges)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const set = (part: Partial<Settings>) => {
    if (!node.data.op && 'ratio' in part) rememberUse(node.type, { ratio: part.ratio as string })
    patch(node.id, { settings: { ...node.data.settings, ...part }, ...(node.data.outputs.length ? {} : { aspect: undefined }) })
  }
  const Icon = node.type === 'audio' ? IconClock : IconFrame
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} title={summary(node)} onClick={() => setOpen(!open)}>
        <Icon /><span className="cr-gen-pick-text">{summary(node)}</span><IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-settings">
        {node.type === 'image' && (node.data.op?.type === 'scene'
          ? <SceneOptions s={node.data.settings} set={set} />
          : <ImageOptions node={node} s={node.data.settings} set={set} />)}
        {node.type === 'video' && <VideoOptions node={node} s={node.data.settings} set={set} />}
        {node.type === 'audio' && <AudioOptions node={node} s={node.data.settings} set={set} />}
      </Popover>
    </>
  )
}
