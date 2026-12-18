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
export const FOLLOW_WIDTH = 350
const DOCK_ROOM = 220

export function useFollowHeight(id: string) {
  return useEdit((s) => {
    if (s.nodeId !== id || s.expanded) return 0
    const [w, h] = outputSize(s.tl, 1080)
    return Math.round((FOLLOW_WIDTH * h) / w)
  })
}

function useFollow(id: string, height: number) {
  const rf = useReactFlow()
  const on = height > 0
  useEffect(() => {
    if (!on) return
    const before = rf.getViewport()
    const frame = requestAnimationFrame(() => {
      const node = rf.getInternalNode(id)
      const pane = document.querySelector('.react-flow')
      if (!node || !pane) return
      const { x, y } = node.internals.positionAbsolute
      const { zoom } = before
      const room = Math.max(100, pane.clientHeight - DOCK_ROOM)
      void rf.setViewport({ x: pane.clientWidth / 2 - (x + FOLLOW_WIDTH / 2) * zoom, y: room / 2 - (y + height / 2) * zoom, zoom }, { duration: 300, interpolate: 'linear' })
    })
    return () => {
      cancelAnimationFrame(frame)
      void rf.setViewport(before, { duration: 300, interpolate: 'linear' })
    }
  }, [id, on, height, rf])
}

function Body({ node }: { node: EditNode }) {
  const editing = useEdit((s) => s.nodeId === node.id)
  const open = useEdit((s) => s.open)
  const patch = useReel((s) => s.patch)
  useReel((s) => s.edges)
  const videos = upstream(node.id).filter((n) => n.type === 'video' && currentOutput(n))
  const follow = useFollowHeight(node.id)
  useFollow(node.id, follow)
  if (follow) return <div className="cr-edit-card is-following"><Preview /></div>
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
