import { useEffect, useRef, useState } from 'react'

import { controlOf, modeGraph, plannedCounts } from '../generate'
import { t } from '../../platform/i18n'
import { LONG_RANGE } from '../longVideo'
import { AUTO_RATIO, missingIn, modelOf, recheckModels, unreachableNames, useModelCheck, VIDEO_MODES, type VideoMode } from '../models'
import { defaultSettings } from '../settings'
import { useReel, type NodeOf } from '../../canvas/store'
import { bestMode, effectiveMode, ignoredMedia, modeBlocked, modeIgnored } from '../videoModes'
import { IconChevron, IconImage, IconMic } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { IconModeEdit, IconModeFrames, IconModeImages, IconModeRef, IconModeTalk, IconModeText, IconModeVideo } from './icons'
import { IconKeyframes } from './Keyframes'
import { IconLong } from './LongVideo'
import { clipToEdit, editRegion } from '../../tools/video/regionEdit'
import '../../styles/generation.css'

const MENU: VideoMode[] = ['text', 'reference', ...VIDEO_MODES.filter((m) => m !== 'text' && m !== 'reference' && m !== 'audioRef')]

const ICONS: Record<VideoMode, typeof IconImage> = {
  text: IconModeText,
  reference: IconModeRef,
  image: IconImage,
  frames: IconModeFrames,
  imageRef: IconModeImages,
  videoRef: IconModeVideo,
  audioRef: IconMic,
  talking: IconModeTalk,
  keyframes: IconKeyframes,
  long: IconLong,
}

const ONE_RUN: VideoMode[] = ['long', 'keyframes']

export function ModePicker({ node }: { node: NodeOf<'video'> }) {
  const patch = useReel((s) => s.patch)
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const counts = plannedCounts(node)
  const control = controlOf(node)
  const s = node.data.settings
  const model = modelOf(node.data.model)
  const mode = effectiveMode(s.mode, counts, model?.modes)
  const pick = (next: VideoMode) => {
    const ratio = next === 'text' ? (s.ratio === AUTO_RATIO ? '16:9' : s.ratio) : next === s.mode ? s.ratio : AUTO_RATIO
    const entering = next === 'long' && s.mode !== 'long'
    const leaving = next !== 'long' && s.mode === 'long'
    const base = defaultSettings('video')
    const keyed = next === 'keyframes' && s.mode !== 'keyframes' ? Math.max(s.duration, (counts.images - 1) * 3) : s.duration
    const duration = entering ? LONG_RANGE.default : leaving ? base.duration : keyed
    const single = ONE_RUN.includes(next) && !ONE_RUN.includes(s.mode ?? 'text')
    patch(node.id, { settings: { ...s, mode: next, ratio, duration, ...(single ? { count: 1 } : {}) } })
  }
  useEffect(() => { if (mode !== s.mode && (s.mode || !node.data.outputs.length)) pick(mode) }, [mode, s.mode])
  const linked = `${counts.images}/${counts.videos}/${counts.audios}`
  const seen = useRef(linked)
  useEffect(() => {
    if (seen.current === linked) return
    seen.current = linked
    const best = bestMode(counts, model?.modes)
    if (ignoredMedia(mode, counts).length && best !== mode && !ignoredMedia(best, counts).length) pick(best)
  }, [linked])
  useModelCheck((c) => c.at)
  const Icon = ICONS[mode]
  // channels report what they can run themselves: there are no local workflows to check any more
  const graphs: string[] = []
  const warning = modeIgnored(mode, counts)
  const offline = unreachableNames()
  const clip = clipToEdit(node)
  const toggle = () => {
    if (!open) recheckModels()
    setOpen(!open)
  }
  return (
    <>
      <button ref={ref} className={`cr-gen-pick${open ? ' is-open' : ''}`} title={warning ?? t(`gen.mode.${mode}`)} onClick={toggle}>
        <Icon /><span className="cr-gen-pick-text">{t(`gen.mode.${mode}`)}</span>{control && <em className="cr-mode-control">{t('gen.withControl', t(`vt.motion.${control.data.op?.type === 'motion' ? control.data.op.kind : 'depth'}`))}</em>}
        {warning && <i className="cr-mode-warn">!</i>}<IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-mode-menu">
        <div className="cr-mode-title">{t('gen.modeTitle')}</div>
        {offline.length > 0 && <div className="cr-mode-offline">{t('models.unreachable', offline.join(t('vm.and')))}</div>}
        {MENU.map((m) => {
          const missing = graphs.length ? missingIn(modeGraph(m, graphs)) : []
          const blocked = model?.modes && !model.modes.includes(m) ? t('customWorkflows.modeNotIn', model.label)
            : missing.length ? t('models.notInstalled', missing[0]) : modeBlocked(m, counts)
          const ignored = !blocked && modeIgnored(m, counts)
          const ItemIcon = ICONS[m]
          return (
            <button key={m} className={m === mode ? 'is-active' : ''} disabled={!!blocked} title={blocked || ignored || ''} onClick={() => { pick(m); setOpen(false) }}>
              <ItemIcon />{t(`gen.mode.${m}`)}{ignored && <i className="cr-mode-warn">!</i>}
            </button>
          )
        })}
        <div className="cr-mode-sep" />
        <button disabled={!clip} title={t(clip ? 'gen.mode.editTip' : 'gen.mode.editNeed')} onClick={() => { setOpen(false); editRegion(node) }}>
          <IconModeEdit />{t('gen.mode.edit')}
        </button>
        <small className="cr-mode-note">{t(clip ? 'gen.mode.editTip' : 'gen.mode.editNeed')}</small>
      </Popover>
    </>
  )
}
