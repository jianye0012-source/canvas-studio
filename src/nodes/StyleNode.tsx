import type { NodeProps } from '@xyflow/react'

import { t } from '../platform/i18n'
import { STYLE_SIZE } from '../canvas/layout'
import type { NodeOf } from '../canvas/store'
import { materialOf } from '../generation/materials'
import { CAMERA_FIELDS, gearLabel } from '../direction/camera'
import { RHYTHMS } from '../direction/catalog'
import { CATEGORIES, hasCategory, isEmpty } from '../direction/direction'
import { categoryLabel, valueLabel } from '../direction/labels'
import { CompositionDiagram, PaletteStrip, RhythmDiagram } from '../direction/ui/diagrams'
import { DirectionRow } from '../direction/ui/DirectionRow'
import { NodeShell } from './NodeShell'
import '../styles/direction.css'

function Visual({ node }: { node: NodeOf<'style'> }) {
  const d = node.data.settings
  const preview = materialOf(d.style)?.preview
  if (preview) return <img className="cr-look-visual" src={preview} alt="" loading="lazy" decoding="async" draggable={false} />
  if (d.palette) return <div className="cr-look-visual is-palette"><PaletteStrip colors={d.palette.colors} /></div>
  if (d.composition) return <div className="cr-look-visual"><CompositionDiagram id={d.composition} /></div>
  const rhythm = RHYTHMS.find((r) => r.id === d.rhythm)
  if (rhythm) return <div className="cr-look-visual is-rhythm"><RhythmDiagram shots={rhythm.shots} /></div>
  if (isEmpty(d)) return <div className="cr-look-visual is-blank">{t('look.pick')}</div>
  const gear = CAMERA_FIELDS.flatMap((f) => (d.camera?.[f] === undefined ? [] : [<b key={f}>{gearLabel(f, d.camera[f]!)}</b>]))
  return <div className="cr-look-visual is-camera">{gear.length ? gear : <b>{valueLabel(d, 'style')}</b>}</div>
}

export function StyleNode(props: NodeProps<NodeOf<'style'>>) {
  const node = props as unknown as NodeOf<'style'>
  const d = node.data.settings
  return (
    <NodeShell node={node} width={STYLE_SIZE} height={STYLE_SIZE} source>
      <div className="cr-look">
        <Visual node={node} />
        <ul className="cr-look-lines">
          {CATEGORIES.filter((c) => hasCategory(d, c)).map((c) => (
            <li key={c}><small>{categoryLabel(c)}</small><span>{valueLabel(d, c)}</span></li>
          ))}
        </ul>
        <DirectionRow node={node} compact />
      </div>
    </NodeShell>
  )
}
