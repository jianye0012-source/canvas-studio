import { useReactFlow } from '@xyflow/react'
import { Fragment } from 'react'

import { t } from '../../platform/i18n'
import { importDocument } from '../../nodes/TextTools'
import { IconChevronRight, IconScissors, KIND_ICONS } from '../../ui/icons'
import { buildStarter, STARTER_IDS, starterKinds, type StarterId } from '../starters'

export function StarterCards() {
  const rf = useReactFlow()
  const start = (id: StarterId) => {
    const at = rf.screenToFlowPosition({ x: innerWidth * 0.2, y: innerHeight * 0.25 })
    const ids = buildStarter(id, at)
    setTimeout(() => void rf.fitView({ nodes: ids.map((n) => ({ id: n })), duration: 300, padding: 0.25, maxZoom: 1 }), 60)
    if (id === 'documentToScript') void importDocument(ids[0])
  }
  return (
    <div className="cr-starters">
      <h3>{t('starter.heading')}</h3>
      <div className="cr-starter-grid">
        {STARTER_IDS.map((id) => (
          <button key={id} className="cr-starter" onClick={() => start(id)}>
            <span className="cr-starter-flow">
              {starterKinds(id).map((kind, i) => {
                const Icon = kind === 'edit' ? IconScissors : KIND_ICONS[kind]
                return <Fragment key={i}>{i > 0 && <IconChevronRight />}<Icon size={16} /></Fragment>
              })}
            </span>
            <strong>{t(`starter.${id}.title`)}</strong>
            <small>{t(`starter.${id}.desc`)}</small>
          </button>
        ))}
      </div>
    </div>
  )
}
