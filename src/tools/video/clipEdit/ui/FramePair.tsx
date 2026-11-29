import { useState } from 'react'

import { t } from '../../../../platform/i18n'

/** The reference frame before and after the edit, side by side; the area that will change in the clip can be tinted over the edit. */
export function FramePair({ before, after, region, stale }: { before: string; after: string; region?: string; stale: boolean }) {
  const [shown, setShown] = useState(true)
  return (
    <div className={`cr-ce-pair${stale ? ' is-stale' : ''}`}>
      <figure>
        <img src={before} alt="" draggable={false} />
        <figcaption>{t('ce.before')}</figcaption>
      </figure>
      <figure>
        <div className="cr-ce-shot">
          <img src={after} alt="" draggable={false} />
          {region && shown && <span className="cr-ce-region" style={{ maskImage: `url("${region}")`, WebkitMaskImage: `url("${region}")` }} />}
        </div>
        <figcaption>
          {t('ce.after')}
          {region && <button onClick={() => setShown(!shown)}>{t(shown ? 'ce.hideArea' : 'ce.showArea')}</button>}
        </figcaption>
      </figure>
    </div>
  )
}
