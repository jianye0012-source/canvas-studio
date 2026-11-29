import { useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { run } from '../generation/jobs'
import { useReel } from '../canvas/store'
import { IconChevron } from '../ui/icons'
import { Popover } from '../ui/Popover'
import { useEdit } from './editStore'
import { EXPORT_FORMATS, EXPORT_HEIGHTS, exportAs, outputSize, shownHeight, type ExportFormat } from './export'
import { endOf, mainClips, mainTrack, videoEnd, type Timeline } from './model'
import { exportNle, type NleFormat } from './nleExport'

const MAX_DURATION = 1200

function audioEnd(tl: Timeline) {
  return Math.max(0, ...tl.clips.filter((c) => c.type === 'audio'
    && !tl.audioTrackMutedPerTrack[c.zIndex - tl.videoTrackCount]
    && !tl.audioTrackHiddenPerTrack[c.zIndex - tl.videoTrackCount]).map(endOf))
}

export function ExportMenu({ nodeId, open, setOpen }: { nodeId: string; open: boolean; setOpen: (open: boolean) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [where, setWhere] = useState<'canvas' | 'local' | null>(null)
  const [confirming, setConfirming] = useState(false)
  const tl = useEdit((s) => s.tl)
  const node = useReel((s) => s.nodes.find((n) => n.id === nodeId))
  const cap = Math.min(...outputSize(tl, 99999))
  const heights = EXPORT_HEIGHTS.filter((h, i) => i === 0 || h <= cap)
  const [picked, setHeight] = useState<number | null>(null)
  const height = shownHeight(heights, picked)
  const [format, setFormat] = useState<ExportFormat>('mp4')
  const [packing, setPacking] = useState(false)
  const busy = !!node?.data.job
  const end = videoEnd(tl)
  const main = mainClips(tl)
  const tooLong = end > MAX_DURATION
  const mainEnd = main.length ? endOf(main[main.length - 1]) : 0
  const overlaysPast = tl.clips.some((c) => c.type === 'video' && c.zIndex !== mainTrack(tl) && endOf(c) > mainEnd + 0.02)
  const reset = () => { setWhere(null); setConfirming(false) }
  const project = (kind: NleFormat) => {
    setOpen(false)
    void exportNle(nodeId, kind, setPacking)
  }
  const go = () => {
    if (!node) return
    if (!confirming && audioEnd(tl) > end + 0.02) return setConfirming(true)
    useReel.getState().patch(nodeId, { settings: { ...node.data.settings, resolution: `${height}P` } })
    exportAs(nodeId, format, where === 'local')
    void run(nodeId)
    setOpen(false)
    reset()
    if (where === 'local') useEdit.getState().close()
  }
  return (
    <>
      <button ref={ref} className="cr-tl-export" disabled={busy || packing || !main.length} onClick={() => { reset(); setOpen(!open) }}>
        {busy ? t('edit.exporting') : packing ? t('nle.packing') : t('edit.export')}<IconChevron />
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => { setOpen(false); reset() }} className="cr-zoom-menu cr-tl-export-menu">
        {!where ? (
          <>
            <h5>{t('edit.exportTo')}</h5>
            <button onClick={() => setWhere('canvas')}>{t('edit.exportCanvas')}</button>
            <button onClick={() => setWhere('local')}>{t('edit.exportLocal')}</button>
            <button onClick={() => project('premiere')}>{t('nle.exportPremiere')}</button>
            <button onClick={() => project('jianying')}>{t('nle.exportJianying')}</button>
          </>
        ) : confirming ? (
          <div className="cr-tl-export-form">
            <h5>{t('edit.confirmTitle')}</h5>
            <p>{t('edit.audioPastVideo')}</p>
            <div className="cr-tl-actions">
              <button onClick={() => setConfirming(false)}>{t('edit.cancel')}</button>
              <button className="is-primary" onClick={go}>{t('edit.confirmExport')}</button>
            </div>
          </div>
        ) : (
          <div className="cr-tl-export-form">
            <h5>{t('edit.exportSettings')}</h5>
            <span>{t('edit.resolution')}</span>
            <div className="cr-opt-row">{heights.map((h) => <button key={h} className={h === height ? 'is-active' : ''} onClick={() => setHeight(h)}>{h}P</button>)}</div>
            <span>{t('edit.format')}</span>
            <div className="cr-opt-row">{EXPORT_FORMATS.map((f) => <button key={f} className={f === format ? 'is-active' : ''} onClick={() => setFormat(f)}>{f.toUpperCase()}</button>)}</div>
            {tooLong && <p className="is-error">{t('edit.tooLong')}</p>}
            {overlaysPast && <p>{t('edit.overlaysPast')}</p>}
            <div className="cr-tl-actions">
              <button onClick={() => setWhere(null)}>{t('edit.cancel')}</button>
              <button className="is-primary" disabled={tooLong} onClick={go}>{t('edit.confirmExport')}</button>
            </div>
          </div>
        )}
      </Popover>
    </>
  )
}
