import { useEffect, useState } from 'react'

import { outliers, useOutlierCheck } from '../clusters'
import { t } from '../../platform/i18n'
import { useReel } from '../store'
import { useFocusNode } from '../../library/ui/AssetsDrawer'
import { IconClose } from '../../ui/icons'
import '../../styles/canvas.css'

export function OutlierNotice({ minZoom }: { minZoom: number }) {
  const project = useReel((s) => s.id)
  const nodes = useReel((s) => s.nodes)
  const focus = useFocusNode()
  const round = useOutlierCheck((s) => s.round)
  const [ids, setIds] = useState<string[]>([])
  const [at, setAt] = useState(0)
  useEffect(() => {
    const timer = setTimeout(() => { setIds(outliers(useReel.getState().nodes, minZoom).map((n) => n.id)); setAt(0) }, 300)
    return () => clearTimeout(timer)
  }, [project, minZoom, round])
  const live = ids.map((id) => nodes.find((n) => n.id === id)).filter((n) => !!n)
  if (!live.length) return null
  const i = at % live.length
  const locate = () => {
    focus(live[i])
    setAt(i + 1)
  }
  return (
    <div className="cr-outliers" role="status">
      <span>{t('arrange.outliers', live.length)}</span>
      <button className="cr-outliers-go" onClick={locate}>{live.length === 1 ? t('arrange.locate') : t('arrange.locateNext', i + 1, live.length)}</button>
      <button className="cr-outliers-close" aria-label={t('arrange.dismiss')} onClick={() => setIds([])}><IconClose size={14} /></button>
    </div>
  )
}
