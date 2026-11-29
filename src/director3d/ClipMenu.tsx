import { useEffect, useState } from 'react'

import { t } from '../platform/i18n'
import { deleteClip, duplicateClip, patchClip, splitClip } from './clipEdit'
import type { Composition, MotionClip } from './model'
import { motionLength } from './motion'
import { NumberBox, Select, Toggle } from './panels/fields'
import '../styles/director3d.css'

interface Props { composition: Composition; trackId: string; clip: MotionClip; time: number; x: number; y: number; commit: (next: Composition) => void; onClose: () => void }

const MAX_CLIP_LAYERS = 4

export function ClipMenu({ composition: c, trackId, clip, time, x, y, commit, onClose }: Props) {
  const [length, setLength] = useState<number | null>(null)
  useEffect(() => {
    void motionLength(clip).then(setLength, () => setLength(null))
  }, [clip.motion, clip.source])
  const set = (patch: Partial<MotionClip>) => commit(patchClip(c, trackId, clip.id, patch))
  const act = (next: Composition) => {
    commit(next)
    onClose()
  }
  const max = length ?? 10
  const sourceIn = clip.sourceIn ?? 0
  const sourceOut = clip.sourceOut ?? max
  const inside = time > clip.start + 0.05 && time < clip.end - 0.05
  const locked = !!clip.locked
  const loop = clip.loop !== false
  return (
    <div className="d3t-menu-mask" onPointerDown={onClose}>
      <div className="d3t-menu d3m-clip" style={{ left: Math.min(x, innerWidth - 240), top: Math.max(8, Math.min(y, innerHeight - 450)) }} onPointerDown={(e) => e.stopPropagation()}>
        <div className="d3t-menu-title">{t('d3m.clip.menu')}</div>
        <fieldset className="d3m-clip-body" disabled={locked}>
          <button disabled={!inside} onClick={() => act(splitClip(c, trackId, clip.id, time))}>{t('d3m.clip.split')}</button>
          <button onClick={() => act(duplicateClip(c, trackId, clip.id))}>{t('d3m.clip.duplicate')}</button>
          <div className="d3m-clip-row">
            {t('d3m.clip.layer')}
            <NumberBox value={(clip.layer ?? 0) + 1} step={1} digits={0} onChange={(v) => set({ layer: Math.min(MAX_CLIP_LAYERS, Math.max(1, Math.round(v))) - 1 })} />
          </div>
          <div className="d3m-clip-row">{t('d3m.clip.loop')}<Toggle on={loop} onChange={(on) => set({ loop: on })} /></div>
          {!loop && (
            <div className="d3m-clip-row">{t('d3m.clip.completion')}
              <Select
                value={clip.completion ?? 'hold'}
                options={[{ value: 'hold', label: t('d3m.clip.hold') }, { value: 'reset', label: t('d3m.clip.reset') }]}
                onChange={(completion) => set({ completion })}
              />
            </div>
          )}
          <div className="d3m-clip-row">{t('d3m.clip.reverse')}<Toggle on={!!clip.reverse} onChange={(reverse) => set({ reverse })} /></div>
          <div className="d3m-clip-row">{t('d3m.clip.playRate')}<NumberBox value={clip.speed ?? 1} digits={2} onChange={(v) => set({ speed: Math.min(4, Math.max(0.1, v)) })} /></div>
          <div className="d3m-clip-row">{t('d3m.clip.sourceIn')}<NumberBox value={sourceIn} digits={2} onChange={(v) => set({ sourceIn: Math.min(sourceOut - 0.05, Math.max(0, v)) })} /></div>
          <div className="d3m-clip-row">{t('d3m.clip.sourceOut')}<NumberBox value={sourceOut} digits={2} onChange={(v) => set({ sourceOut: Math.min(max, Math.max(sourceIn + 0.05, v)) })} /></div>
        </fieldset>
        <button onClick={() => set({ locked: !locked })}>{t(locked ? 'd3m.clip.unlock' : 'd3m.clip.lock')}</button>
        <button className="is-danger" disabled={locked} onClick={() => act(deleteClip(c, trackId, clip.id))}>{t('d3m.clip.delete')}</button>
      </div>
    </div>
  )
}
