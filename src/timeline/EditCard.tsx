import { useReactFlow } from '@xyflow/react'
import { useEffect } from 'react'

import { t } from '../platform/i18n'
import { currentOutput, upstream, useReel, type EditNode } from '../canvas/store'
import { IconScissors } from '../ui/icons'
import { useAgentDone } from './AiEdit'
import { agentBusy, paramsOf, PRESET_PARAMS, type AiMode } from './aiModes'
import { MODE_ICONS } from './AiPickers'
import { useEdit } from './editStore'
import { outputSize } from './export'
import { Preview } from './Preview'

const TRY: AiMode[] = ['trailer', 'cutdown', 'interview', 'musicCut', 'voiceover']
const RULER = Array.from({ length: 12 }, (_, i) => (i ? `0:${String(i * 2).padStart(2, '0')}` : '0'))
const FOLLOW_WIDTH = 350

function useFollow(id: string, on: boolean) {
  const rf = useReactFlow()
  useEffect(() => {
    if (!on) return
    const frame = requestAnimationFrame(() => {
      const node = rf.getInternalNode(id)
      const box = document.querySelector('.cr-edit-follow')?.getBoundingClientRect()
      const dock = document.querySelector('.cr-tl-dock')?.getBoundingClientRect()
      const pane = document.querySelector('.react-flow')?.getBoundingClientRect()
      if (!node || !box || !dock || !pane) return
      const { zoom } = rf.getViewport()
      const { x, y } = node.internals.positionAbsolute
      const w = box.width / zoom
      const h = box.height / zoom
      void rf.setViewport({ x: pane.width / 2 - x - w / 2, y: (dock.top - pane.top) / 2 - y - h / 2, zoom: 1 }, { duration: 300 })
    })
    return () => cancelAnimationFrame(frame)
  }, [id, on, rf])
}

function Body({ node }: { node: EditNode }) {
  const editing = useEdit((s) => s.nodeId === node.id)
  const expanded = useEdit((s) => s.expanded)
  const open = useEdit((s) => s.open)
  const patch = useReel((s) => s.patch)
  useReel((s) => s.edges)
  const videos = upstream(node.id).filter((n) => n.type === 'video' && currentOutput(n))
  const ratio = useEdit((s) => (s.nodeId === node.id ? outputSize(s.tl, 1080).join(' / ') : ''))
  useFollow(node.id, editing && !expanded)
  if (editing && !expanded) return <div className="cr-edit-card is-following"><div className="cr-edit-follow" style={{ width: FOLLOW_WIDTH, aspectRatio: ratio }}><Preview /></div></div>
  if (editing) return <div className="cr-edit-card is-editing" />
  if (!videos.length) {
    return (
      <div className="cr-empty cr-edit-empty">
        <div className="cr-empty-icon"><IconScissors size={56} /></div>
        <div className="cr-empty-try">{t('edit.emptyNode')}</div>
        <div className="cr-edit-try">
          <span>{t('node.try')}</span>
          {TRY.map((mode) => {
            const Icon = MODE_ICONS[mode]
            return (
              <button key={mode} className="nodrag" onClick={() => patch(node.id, { aiEdit: { ...paramsOf(node), ...PRESET_PARAMS[mode], mode }, prompt: t(`aiEdit.preset.${mode}`) })}>
                <Icon size={16} />{t(`aiEdit.mode.${mode}`)}
              </button>
            )
          })}
        </div>
      </div>
    )
  }
  return (
    <div className="cr-edit-card is-filled" onDoubleClick={() => open(node.id)}>
      <div className="cr-edit-cover">
        <video src={currentOutput(videos[0])!} muted preload="metadata" />
        <div className="cr-edit-open-wrap">
          <IconScissors size={40} />
          <button className="cr-edit-open nodrag" onClick={() => open(node.id)}>{t('edit.open')}</button>
        </div>
      </div>
      <div className="cr-edit-ruler">{RULER.map((x) => <span key={x}>{x}</span>)}</div>
      <i className="cr-edit-lane" />
      <i className="cr-edit-lane" />
    </div>
  )
}

export function EditCard({ node }: { node: EditNode }) {
  useAgentDone(node)
  return (
    <>
      <Body node={node} />
      {agentBusy(node) && (
        <div className="cr-running">
          <div className="cr-spinner" />
          <div className="cr-running-text">{t('aiEdit.editing')}</div>
        </div>
      )}
    </>
  )
}
