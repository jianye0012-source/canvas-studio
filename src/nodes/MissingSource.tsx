import { useEffect, useRef, useState } from 'react'

import { t } from '../platform/i18n'
import { isViewUrl } from '../canvas/thumbs'

export type SourceState = 'ok' | 'missing' | 'noPreview'

/** Called when a node's preview fails to load: the source file is checked once, so a canvas that loads fine sends nothing extra. */
export function useSourceState(src: string) {
  const [state, setState] = useState<SourceState>('ok')
  const current = useRef(src)
  current.current = src
  useEffect(() => setState('ok'), [src])
  const failed = () => {
    if (!isViewUrl(src)) return
    void fetch(src, { method: 'HEAD' }).then((r) => { if (current.current === src) setState(r.ok ? 'noPreview' : 'missing') }, () => {})
  }
  return [state, failed] as const
}

export function MissingSource() {
  return (
    <div className="cr-missing" role="status">
      <b>{t('node.sourceMissing')}</b>
      <span>{t('node.sourceMissingHint')}</span>
    </div>
  )
}
