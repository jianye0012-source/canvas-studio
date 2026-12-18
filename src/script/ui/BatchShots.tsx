import { useState, type ReactNode } from 'react'

import { assetGroups } from '../entityRefs'
import { t } from '../../platform/i18n'
import { shotKey, type Shot } from '../script'
import { clipPrompt, generateShots, generateShotVideos, readyRefs, REF_LIMIT, shotFrame, shotPrompt, videoRange } from '../scriptBatch'
import { kindNode, useReel, type NodeOf } from '../../canvas/store'
import { Check, Modal } from './Modal'
import { assetImage } from '../stages'
import { focusOn } from '../../canvas/focus'
import '../../styles/script.css'

export type BatchKind = 'shots' | 'videos'

const shotList = (shots: Shot[]) => shots.map((s) => s.number).join(t('sp.listSep'))

function focusGroup(ids: string[]) {
  const { nodes, edges, setGraph } = useReel.getState()
  const group = nodes.find((n) => n.id === ids[0])?.parentId
  setGraph(nodes.map((n) => ({ ...n, selected: n.id === group })), edges)
  if (group) focusOn([group])
}

function Row({ shot, on, summary, full, extra, onToggle }: { shot: Shot; on: boolean; summary: string; full: string; extra?: ReactNode; onToggle: () => void }) {
  const [open, setOpen] = useState(false)
  return (
    <div className={`cr-sb2-row${open ? ' is-open' : ''}`}>
      <Check on={on} onClick={onToggle} />
      <b>{t('sp.shotLabel', shot.number)}</b>
      <span title={open ? undefined : full}>{open ? full : summary || t('sp.empty')}</span>
      {extra}
      <button className="cr-sb2-more" onClick={() => setOpen(!open)}>{t(open ? 'sp.collapse' : 'sp.detail')}</button>
    </div>
  )
}

export function BatchShots({ node, kind, onClose }: { node: NodeOf<'script'>; kind: BatchKind; onClose: () => void }) {
  const nodes = useReel((s) => s.nodes)
  const script = node.data.script!
  const all = script.shots.map(shotKey)
  const [picked, setPicked] = useState(all)
  const [durations, setDurations] = useState<Record<string, number>>(() => Object.fromEntries(script.shots.map((s) => [shotKey(s), s.duration])))
  const [min, max] = videoRange()
  const chosen = script.shots.filter((s) => picked.includes(shotKey(s)))
  const toggle = (key: string) => setPicked(picked.includes(key) ? picked.filter((k) => k !== key) : [...picked, key])
  const video = kind === 'videos'

  const live = kindNode(node.id, 'script') ?? node
  const outOfRange = chosen.filter((s) => durations[shotKey(s)] < min || durations[shotKey(s)] > max)
  const unframed = chosen.filter((s) => !shotFrame(live, s))
  const bare = unframed.filter((s) => !readyRefs(live, s, 'videoPrompt').length)
  const crowded = unframed.filter((s) => readyRefs(live, s, 'videoPrompt').length > REF_LIMIT)
  const assetsReady = !unframed.length || assetGroups(script).flatMap(([, list]) => list).every((a) => assetImage(nodes, node.id, a.id))
  const noPrompt = chosen.some((s) => !(video ? s.videoPrompt || s.plot : s.imagePrompt).trim())
  const reason = video
    ? (outOfRange.length ? t('sp.durationBlocked', shotList(outOfRange)) : '')
      || (bare.length ? t('sp.missingRefs', shotList(bare)) : '')
      || (crowded.length ? t('sp.tooManyRefs', shotList(crowded), REF_LIMIT) : '')
      || (!assetsReady ? t('sp.assetsFirst') : '')
      || (noPrompt ? t('sp.videoPromptFirst') : '')
    : noPrompt ? t('sp.imagePromptFirst') : ''
  const blocked = !chosen.length || !!reason

  const submit = () => {
    const ids = video ? generateShotVideos(live, picked, durations) : generateShots(live, picked)
    onClose()
    focusGroup(ids)
  }

  return (
    <Modal title={t(video ? 'sp.videoTitle' : 'sp.shotTitle')} wide onClose={onClose}>
      <p className="cr-sb2-hint">{t(video ? 'sp.videoHint' : 'sp.shotHint')}</p>
      {video && crowded.length > 0 && <p className="cr-sb2-warn">{t('sp.tooManyRefs', shotList(crowded), REF_LIMIT)}</p>}
      <div className="cr-sc-list cr-sb2-list">
        {script.shots.map((s) => {
          const key = shotKey(s)
          const full = video ? clipPrompt(live, s) : shotPrompt(live, s)
          const text = video ? s.videoPrompt || s.plot : s.imagePrompt || s.plot
          const d = durations[key]
          const extra = video && (
            <label className={`cr-sb2-dur${d < min || d > max ? ' is-bad' : ''}`} title={d < min || d > max ? t('sp.durationRange', min, max, s.duration) : undefined}>
              <input
                type="number"
                min={min}
                max={max}
                step={1}
                value={d}
                onChange={(e) => { const v = Number(e.target.value); if (Number.isFinite(v)) setDurations({ ...durations, [key]: Math.round(v) }) }}
              />s
            </label>
          )
          return (
            <Row
              key={key}
              shot={s}
              on={picked.includes(key)}
              summary={video && text.length > 60 ? `${text.slice(0, 60)}...` : text}
              full={full || t('sp.empty')}
              extra={extra}
              onToggle={() => toggle(key)}
            />
          )
        })}
      </div>
      <footer className="cr-sc-modal-foot">
        <Check on={!!all.length && picked.length === all.length} onClick={() => setPicked(picked.length === all.length ? [] : all)} />
        <b>{t('shots.selectAll')}</b>
        <span className="cr-sc-muted">{t('shots.selected', picked.length, all.length)}</span>
        <span className="cr-gen-fill" />
        <span className="cr-sb2-tip" title={reason || t(video ? 'sp.videoGroupTip' : 'sp.shotGroupTip')}>
          <button className="cr-sc-cta" disabled={blocked} onClick={submit}>{t(video ? 'sp.confirmVideos' : 'sp.confirmShots', picked.length)}</button>
        </span>
      </footer>
    </Modal>
  )
}
