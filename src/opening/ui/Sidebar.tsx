import { useRef, useState, type ReactNode } from 'react'

import { grabFrame } from '../../tools/video/frames'
import { t } from '../../platform/i18n'
import { OPENING_SECONDS } from '../opening'
import { VIDEO_RESOLUTIONS } from '../../generation/defaults'
import { generate } from '../jobs'
import { addVersion, currentTab, currentVersion, isReady, keyframeUrl, setTab, useOpening, type Tab } from '../store'
import { pickFiles } from '../../ui/files'
import { IconChevron, IconHistory, IconImage, IconSpark, IconUpload } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { BlendModal, clock } from './BlendModal'
import { HistoryPicker } from './HistoryPicker'
import { IconFilm, IconMotion, IconRecapture, IconReplace, IconTitle } from './icons'
import { PresetGrid } from './Presets'

function Section({ label, tip, trailing, children }: { label?: string; tip?: string; trailing?: ReactNode; children: ReactNode }) {
  return (
    <section className="cr-op-section">
      {(label || trailing) && (
        <div className="cr-op-section-head">
          <span title={tip}>{label}</span>
          {tip && <i className="cr-op-info" title={tip}>i</i>}
          {trailing && <span className="cr-op-section-trail">{trailing}</span>}
        </div>
      )}
      {children}
    </section>
  )
}

function RefCard({ url, locked, hint, empty }: { url: string; locked: boolean; hint: string; empty: string }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [menu, setMenu] = useState(false)
  const [history, setHistory] = useState(false)
  const [busy, setBusy] = useState(false)
  const generating = useOpening((s) => !!s.nodeId && !!currentVersion(s) && currentVersion(s)?.status === 'loading')
  const pick = (src: string) => addVersion({ source: 'keyframe', kind: 'image', url: src })
  const upload = async () => {
    setMenu(false)
    setBusy(true)
    const [picked] = await pickFiles('image/*', false)
    if (picked) pick(picked.url)
    setBusy(false)
  }
  return (
    <div className="cr-op-ref">
      {url ? <img src={url} alt="" draggable={false} /> : <div className="cr-op-ref-empty"><span><IconImage size={24} /></span>{empty}</div>}
      <div className={`cr-op-ref-cover${menu ? ' is-open' : ''}${locked || busy ? ' is-locked' : ''}`}>
        <button ref={ref} className="cr-op-replace" disabled={locked || generating || busy} title={generating ? t('op.replaceImageGeneratingHint') : hint} onClick={() => setMenu(!menu)}>
          <IconReplace /><span>{t('op.replaceImage')}</span><IconChevron size={16} />
        </button>
      </div>
      {busy && <span className="cr-op-ref-busy"><span className="cr-spinner cr-spinner-sm" /></span>}
      <Popover anchor={ref.current} open={menu} onClose={() => setMenu(false)} placement="bottom" align="center" className="cr-op-menu">
        <button onClick={() => { setMenu(false); useOpening.setState((s) => ({ step: 'keyframe', recapture: s.keyframeSec })) }}><IconRecapture />{t('op.reCapture')}</button>
        <button onClick={() => void upload()}><IconUpload size={18} />{t('op.uploadLocal')}</button>
        <button onClick={() => { setMenu(false); setHistory(true) }}><IconHistory size={18} />{t('op.pickFromHistory')}</button>
      </Popover>
      {history && <HistoryPicker onClose={() => setHistory(false)} onPick={(src) => { setHistory(false); pick(src) }} />}
    </div>
  )
}

function TabSwitch() {
  const tab = useOpening(currentTab)
  const off = useOpening((s) => s.tool !== 'select')
  const tabs: [Tab, string, ReactNode][] = [['design', 'op.tabTitleDesign', <IconTitle key="d" />], ['motion', 'op.tabMotion', <IconMotion key="m" />]]
  return (
    <div className={`cr-op-tabs${off ? ' is-off' : ''}`}>
      {tabs.map(([k, label, icon]) => <button key={k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{icon}<span>{t(label)}</span></button>)}
    </div>
  )
}

function Cta({ label, disabled, busy, hint, onClick }: { label: string; disabled: boolean; busy?: boolean; hint: string; onClick: () => void }) {
  return (
    <div className="cr-op-cta">
      <button title={`1.${hint}`} disabled={disabled || busy} onClick={onClick}>{busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconSpark size={18} />}<span>{label}</span></button>
    </div>
  )
}

function Head({ url, locked, hint }: { url: string; locked: boolean; hint: string }) {
  const tab = useOpening(currentTab)
  return (
    <Section label={t('op.sectionKeyframe')}>
      <div className="cr-op-head">
        <RefCard url={url} locked={locked} hint={hint} empty={t(tab === 'motion' ? 'op.motionEmptyHint' : 'op.designEmptyHint')} />
        <TabSwitch />
        <p className="cr-op-lead">{hint}</p>
      </div>
    </Section>
  )
}

export function DesignTab() {
  const s = useOpening()
  const cur = currentVersion(s)
  const ref = cur ? (cur.source === 'keyframe' ? cur.url : cur.base ?? '') || keyframeUrl(s) : keyframeUrl(s)
  const off = s.tool !== 'select'
  const hint = t('op.replaceImageNoTextHint')
  const design = () => generate({ source: 'design', kind: 'image', base: ref, title: s.title.trim(), preset: s.designPreset, origin: cur ? cur.origin : s.keyframeSec })
  return (
    <>
      <div className="cr-op-scroll">
        <Head url={ref} locked={off || (!!cur && !isReady(cur))} hint={hint} />
        <Section label={t('op.sectionTitle')}>
          <input className="cr-op-input" value={s.title} maxLength={60} disabled={off} placeholder={t('op.titlePlaceholder')} onChange={(e) => useOpening.setState({ title: e.target.value })} />
        </Section>
        <Section label={t('op.sectionStyle')}>
          <PresetGrid type="design" selected={s.designPreset} disabled={off} onSelect={(designPreset) => useOpening.setState({ designPreset })} />
        </Section>
      </div>
      <Cta label={t('op.designTitleCta')} hint={hint} disabled={off || !ref || !s.title.trim()} onClick={() => void design()} />
    </>
  )
}

function Switch({ on, disabled, onChange }: { on: boolean; disabled: boolean; onChange: (v: boolean) => void }) {
  return <button role="switch" aria-checked={on} disabled={disabled} className={`cr-op-switch${on ? ' is-on' : ''}`} onClick={() => onChange(!on)}><i /></button>
}

const segmentStart = (origin: number, duration: number, picked: number | null) => picked ?? Math.min(Math.max(0, origin - OPENING_SECONDS / 2), Math.max(0, duration - OPENING_SECONDS))

export function MotionTab() {
  const s = useOpening()
  const cur = currentVersion(s)
  const [busy, setBusy] = useState(false)
  const [picking, setPicking] = useState(false)
  const src = cur
    ? (isReady(cur) && cur.kind === 'image' ? { url: cur.url, origin: cur.origin } : { url: cur.base || keyframeUrl(s), origin: cur.origin })
    : { url: keyframeUrl(s), origin: s.keyframeSec }
  const long = s.duration >= OPENING_SECONDS
  const fromVideo = !src.url || src.origin !== undefined
  const canBlend = long && fromVideo
  const blend = s.blend && canBlend
  const hint = t('op.replaceImageTextHint')
  const why = !long ? t('op.blendOriginalTooShort') : fromVideo ? '' : t('op.blendOriginalNotVideoFrame')
  const detail = long ? '' : s.duration > 0 ? t('op.blendOriginalTooShortDetail', Math.round(s.duration * 10) / 10) : t('op.blendOriginalDurationUnknown')
  const start = segmentStart(src.origin ?? 0, s.duration, s.segment)
  const animate = async () => {
    setBusy(true)
    try {
      const first = blend ? (await grabFrame(s.video, 'current', start)).url : undefined
      void generate({ source: 'motion', kind: 'video', base: src.url, preset: s.motionPreset, origin: src.origin, first, resolution: s.resolution })
    } catch (e) {
      toast(e instanceof Error ? e.message : t('op.blendClipFailed'), true)
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <div className="cr-op-scroll">
        <Head url={s.motionRef || src.url} locked={!!cur && !isReady(cur)} hint={hint} />
        <Section
          label={t('op.blendOriginal')}
          tip={t('op.blendOriginalTip')}
          trailing={<span title={why}><Switch on={blend} disabled={!canBlend} onChange={(v) => useOpening.setState({ blend: v })} /></span>}
        >
          {detail && <p className="cr-op-note">{detail}</p>}
          {blend && <button className="cr-op-link" onClick={() => setPicking(true)}><IconFilm />{t('op.blendPositionLabel')}<span>{clock(start)}-{clock(start + OPENING_SECONDS)}</span></button>}
          {picking && <BlendModal point={src.origin ?? 0} start={start} onClose={() => setPicking(false)} />}
        </Section>
        <Section label={t('op.sectionMotionStyle')}>
          <PresetGrid type="motion" selected={s.motionPreset} onSelect={(motionPreset) => useOpening.setState({ motionPreset })} />
        </Section>
        <Section label={t('op.sectionResolution')}>
          <div className="cr-op-res">
            {VIDEO_RESOLUTIONS.map((r) => <button key={r} className={s.resolution === r ? 'is-active' : ''} onClick={() => useOpening.setState({ resolution: r })}>{r.toUpperCase()}</button>)}
          </div>
        </Section>
      </div>
      <Cta label={t('op.generateMotionCta')} hint={hint} busy={busy} disabled={!src.url} onClick={() => void animate()} />
    </>
  )
}
