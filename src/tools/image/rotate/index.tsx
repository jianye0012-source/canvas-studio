import { t } from '../../../platform/i18n'
import { IconRotate } from '../../ui/icons'
import { part } from '../../ui/part'
import type { ToolDef } from '../../ui/tools'

export default {
  entries: [{ bar: 'image', slot: 'marks', order: 1, vector: true, item: (c) => ({ icon: <IconRotate />, label: t('tb.rotate.title'), act: () => c.open('rotate') }) }],
  modes: {
    rotate: {
      bar: part(() => import('../ui/Rotate').then((m) => m.RotateBar)),
      layer: part(() => import('../ui/Rotate').then(({ RotateLayer }) => ({ node, src }) => <RotateLayer src={src} aspect={node.data.aspect ?? 1} />)),
      exit: async (node, src) => (await import('../ui/Rotate')).exitRotate(node, src),
    },
  },
} satisfies ToolDef
