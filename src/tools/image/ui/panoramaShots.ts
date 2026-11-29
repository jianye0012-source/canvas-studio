import { groupNodes } from '../../../canvas/commands'
import { uploadFile } from '../../../platform/gateway/api'
import { t } from '../../../platform/i18n'
import { sizeFor } from '../../../canvas/layout'
import { rightOf, settle } from '../../../canvas/placement'
import { useReel, type ReelNode } from '../../../canvas/store'

const GAP = 60
const SIDES = ['front', 'left', 'back', 'right']

export const ringYaws = (front: number, n: number) => Array.from({ length: n }, (_, i) => front - (360 / n) * i)

function label(i: number, n: number): string {
  if (n === 1) return t('pv.single')
  return n === 4 ? t(`pv.side.${SIDES[i]}`) : t('pv.ccw', (360 / n) * i)
}

export async function placeShots(source: ReelNode, shots: Blob[], aspect: number) {
  const urls = await Promise.all(shots.map((b, i) => uploadFile(b, `panorama-${i + 1}.png`)))
  const n = urls.length
  const cols = n === 4 ? 2 : n === 12 ? 4 : 1
  const rows = Math.ceil(n / cols)
  const [w, h] = sizeFor(aspect)
  const origin = rightOf(source, cols * (w + GAP), rows * (h + GAP))
  const { addNode, link } = useReel.getState()
  const ids = urls.map((url, i) => {
    const id = addNode('image', { x: origin.x + (i % cols) * (w + GAP), y: origin.y + Math.floor(i / cols) * (h + GAP) }, { outputs: [url], aspect, name: label(i, n) })
    link(source.id, id)
    return id
  })
  const group = n > 1 ? groupNodes(ids, t('pv.group', n)) : null
  if (group) settle(group)
}
