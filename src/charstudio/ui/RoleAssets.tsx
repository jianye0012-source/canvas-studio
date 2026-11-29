import { assetKey, queueAssets, useAssetJobs, type AssetKind } from '../assets'
import { t } from '../../platform/i18n'
import { stateOf, useVoices, voiceSample, type Subject } from '../../library/library'
import { VOICES } from '../../generation/models'
import { IconClose } from '../../ui/icons'
import '../../styles/charstudio.css'

const TILES: { key: string; kind?: AssetKind; label?: string; again?: boolean }[] = [
  { key: 'avatar', kind: 'avatar', label: 'p3s.asset.portrait' },
  { key: 'fullBody' },
  { key: 'expression', kind: 'expression', label: 'p3s.asset.expression', again: true },
  { key: 'turnaround', kind: 'turnaround', label: 'p3s.asset.sheet', again: true },
]

const NONE: AssetKind[] = []

export function RoleAssets({ subject, onClose, readOnly = false }: { subject: Subject; onClose: () => void; readOnly?: boolean }) {
  const state = subject.defaultState ?? null
  const look = stateOf(subject, state)
  const key = assetKey(subject.id, state)
  const runningKinds = useAssetJobs((s) => s.running[key] ?? NONE)
  const failed = useAssetJobs((s) => s.failed[key] ?? NONE)
  const clone = useVoices((s) => s.voices.find((v) => v.id === look.voice))
  const audio = clone?.audio ?? (look.voice && VOICES.includes(look.voice) ? voiceSample(look.voice) : undefined)
  const make = (kind: AssetKind) => void queueAssets(subject.id, state, [kind])
  return (
    <section className="cr-p3s-assets-view" aria-label={`${subject.name} · ${t('p3s.assetsDetail')}`}>
      <header><b>{t('p3s.assetsDetail')}</b><button className="cr-chars-icon" title={t('chars.close')} onClick={onClose}><IconClose size={14} /></button></header>
      <div className="cr-p3s-tiles">
        {TILES.map(({ key: k, kind, label, again }) => {
          const src = kind ? look.sheets?.[kind] : look.image
          const busy = !!kind && runningKinds.includes(kind)
          return (
            <div key={k} className={`cr-p3s-tile is-${k}${src && !busy ? '' : ' is-empty'}`}>
              {src && !busy && <img src={src} alt="" />}
              {kind && !readOnly && (!src || busy) && (
                <div className="cr-p3s-tile-make">
                  <span>{t(label!)}</span>
                  {failed.includes(kind) && !busy && <small>{t('p3s.generateFailed')}</small>}
                  <button disabled={busy} onClick={() => make(kind)}>{busy ? <><i className="cr-spinner cr-spinner-sm" />{t('p3s.generating')}</> : t('p3s.generate')}</button>
                </div>
              )}
              {kind && again && src && !busy && !readOnly && <button className="cr-p3s-tile-again" onClick={() => make(kind)}>{t('p3s.regenerate')}</button>}
            </div>
          )
        })}
      </div>
      {audio && <audio className="cr-p3s-voice" src={audio} controls />}
    </section>
  )
}
