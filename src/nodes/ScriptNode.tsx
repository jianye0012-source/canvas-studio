import type { NodeProps } from '@xyflow/react'
import { useEffect } from 'react'
import { useShallow } from 'zustand/react/shallow'

import { openDirector } from '../agent/modes'
import { t } from '../platform/i18n'
import { scriptMembers } from '../canvas/derived'
import { BASE } from '../canvas/layout'
import { freeSpot, sizeOfNew } from '../canvas/placement'
import { isScreenplay, useEditing } from '../script/screenplay'
import { blankScript } from '../script/script'
import { Editor } from '../script/ui/Editor'
import { HandoffError, ScreenplayCard } from '../script/ui/ScreenplayCard'
import { ScreenplayEditor } from '../script/ui/Screenplay'
import { stages } from '../script/stages'
import { Ring } from '../script/ui/Ring'
import { nodeById, useReel, type NodeOf } from '../canvas/store'
import { IconAgent, IconLines, IconPerson, IconScript, IconVideo } from '../ui/icons'
import { Running } from './JobStatus'
import { NodeShell } from './NodeShell'
import '../styles/script.css'

const GAP = 120
const ROW = 60
const SCREENPLAY_W = 560
const SCREENPLAY_H = 420

const PROMPTS: Partial<Record<'story' | 'video' | 'characters', string>> = { video: 'shots.videoScriptPrompt', characters: 'shots.characterPrompt' }

function seed(id: string, from: 'story' | 'video' | 'characters') {
  const node = nodeById(id)!
  const { addNode, link, patch, setGraph } = useReel.getState()
  const x = node.position.x - BASE - GAP
  if (from === 'story') link(addNode('text', { x, y: node.position.y }, { text: t('shots.sampleStory') }), node.id)
  else if (from === 'video') {
    // the empty video node takes its own width to the left of the script node, on a free spot
    const id = addNode('video', { x, y: node.position.y }, { name: t('shots.referenceVideo') })
    const [w, h] = sizeOfNew(nodeById(id)!)
    const at = freeSpot({ x: node.position.x - w - GAP, y: node.position.y }, w, h, id)
    const { nodes, edges } = useReel.getState()
    setGraph(nodes.map((n) => (n.id === id ? { ...n, position: at } : n)), edges)
    link(id, node.id)
  }
  else [1, 2].forEach((i) => {
    const at = { x: x + BASE - Math.round(BASE * 3 / 4), y: node.position.y + (i - 1) * (BASE + ROW) }
    const settings = { ratio: '3:4', quality: 'standard', resolution: '1K', count: 1, duration: 5 } as const
    link(addNode('image', at, { name: t('shots.characterName', i), settings }), node.id)
  })
  const prompt = PROMPTS[from]
  if (prompt) patch(node.id, { prompt: t(prompt) })
  const { nodes, edges } = useReel.getState()
  setGraph(nodes.map((n) => ({ ...n, selected: n.id === node.id })), edges)
}

export function ScriptNode(props: NodeProps<NodeOf<'script'>>) {
  const node = props as unknown as NodeOf<'script'>
  const patch = useReel((s) => s.patch)
  const nodes = useReel(useShallow((s) => scriptMembers(s.nodes, node.id)))
  const open = useEditing((s) => s.id === node.id)
  const setOpen = (on: boolean) => useEditing.setState({ id: on ? node.id : null })
  const script = node.data.script
  const list = script ? stages(script, node.id, nodes) : []
  const screenplay = isScreenplay(node)

  useEffect(() => {
    if (screenplay && node.data.accepted === undefined) patch(node.id, { accepted: node.data.text })
  }, [screenplay, node.data.accepted, node.data.text, node.id, patch])

  if (screenplay) {
    return (
      <NodeShell node={node} width={SCREENPLAY_W} height={SCREENPLAY_H}>
        <ScreenplayCard node={node} />
        <HandoffError id={node.id} />
        {open && <ScreenplayEditor node={node} onClose={() => setOpen(false)} />}
      </NodeShell>
    )
  }

  return (
    <NodeShell node={node} width={BASE} height={BASE}>
      {script ? (
        <div className="cr-sc-card">
          <div className="cr-sc-card-icon"><IconLines size={56} /></div>
          <div className="cr-sc-card-steps">
            {list.map((s, i) => (
              <div key={s.title} className={`cr-sc-card-step${(script.stage ?? 0) === i ? ' is-current' : ''}`}>
                <Ring n={i + 1} stage={s} size={26} />
                <span>{s.title}</span>
              </div>
            ))}
          </div>
          <div className="cr-sc-card-sum">{t('shots.summary', script.shots.length, script.shots.reduce((a, s) => a + s.duration, 0))}</div>
          <button className="cr-sc-card-open nodrag" onClick={() => setOpen(true)}>{t('shots.open')}</button>
        </div>
      ) : !node.data.job && (
        <div className="cr-empty">
          <div className="cr-empty-icon"><IconLines size={64} /></div>
          <div className="cr-empty-try">{t('node.try')}</div>
          <button className="cr-empty-action nodrag" onClick={() => seed(node.id, 'story')}><IconLines size={16} />{t('shots.fromStory')}</button>
          <button className="cr-empty-action nodrag" onClick={() => seed(node.id, 'video')}><IconVideo size={16} />{t('shots.fromVideo')}</button>
          <button className="cr-empty-action nodrag" onClick={() => seed(node.id, 'characters')}><IconPerson size={16} />{t('shots.fromCharacters')}</button>
          <button className="cr-empty-action nodrag" onClick={() => { patch(node.id, { script: blankScript() }); setOpen(true) }}><IconScript size={16} />{t('shots.manual')}</button>
          <button className="cr-empty-action nodrag" onClick={() => openDirector('adapt')}><IconAgent size={16} />{t('shots.episodes')}</button>
        </div>
      )}
      <Running node={node} />
      {node.data.error && <div className="cr-node-error" title={node.data.error}>{node.data.error}</div>}
      {open && script && <Editor node={node} onClose={() => setOpen(false)} />}
    </NodeShell>
  )
}
