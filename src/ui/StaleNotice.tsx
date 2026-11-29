import { t } from '../platform/i18n'
import { useStale } from './stale'
import '../styles/common.css'

export function StaleNotice() {
  const stale = useStale((s) => s.stale)
  if (!stale) return null
  return (
    <div className="cr-stale" role="alert">
      <span>{t('stale.text')}</span>
      <button onClick={() => location.reload()}>{t('stale.reload')}</button>
    </div>
  )
}
