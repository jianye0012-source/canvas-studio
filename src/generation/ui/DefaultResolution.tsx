import { t } from '../../platform/i18n'
import { setDefaultResolution, setDefaultVideoResolution, useGenDefaults, VIDEO_RESOLUTIONS } from '../defaults'
import { RESOLUTIONS } from '../models'
import '../../styles/gen-settings.css'

function Row({ title, hint, values, value, onPick }: { title: string; hint: string; values: string[]; value: string; onPick: (v: string) => void }) {
  return (
    <>
      <div className="cr-menu-title" title={hint}>{title}</div>
      <div className="cr-menu-seg" role="radiogroup" aria-label={title}>
        {values.map((r) => (
          <button key={r} role="radio" aria-checked={r === value} className={r === value ? 'is-active' : ''} title={hint} onClick={() => onPick(r)}>{r.toUpperCase()}</button>
        ))}
      </div>
    </>
  )
}

/** The default image and video resolutions, as rows in the settings dialog: new nodes and the tool panels start from them. */
export function DefaultResolution() {
  const { resolution, videoResolution } = useGenDefaults()
  return (
    <>
      <Row title={t('defaults.resolution')} hint={t('defaults.resolutionHint')} values={RESOLUTIONS} value={resolution} onPick={setDefaultResolution} />
      <Row title={t('defaults.videoResolution')} hint={t('defaults.videoResolutionHint')} values={VIDEO_RESOLUTIONS} value={videoResolution} onPick={setDefaultVideoResolution} />
    </>
  )
}
