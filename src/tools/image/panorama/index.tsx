import { lazy, Suspense } from 'react'
import { label } from '../../../canvas/derive'

import { t } from '../../../platform/i18n'
import { IconPanorama } from '../../ui/icons'
import type { ToolDef } from '../../ui/tools'
import op from './op'

const PanoramaViewer = lazy(() => import('../ui/PanoramaViewer').then((m) => ({ default: m.PanoramaViewer })))

export default {
  op,
  entries: [{
    bar: 'image', slot: 'create', order: 0,
    item: (c) => (c.node.data.op?.type === 'panorama' || Math.abs((c.node.data.aspect ?? 0) - 2) < 0.02
      ? { icon: <IconPanorama />, label: t('pano.open'), act: () => c.show(<Suspense fallback={null}><PanoramaViewer node={c.node} src={c.src} onClose={() => c.show(null)} /></Suspense>) }
      : { icon: <IconPanorama />, label: t('tools.panorama'), act: () => c.derive({ type: 'panorama' }, label('tools.panorama')) }),
  }],
} satisfies ToolDef
