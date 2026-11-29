import type { NodeProps } from '@xyflow/react'
import { useRef, useState } from 'react'
import { TopToolbar } from '../canvas/ui/TopToolbar'

import { t } from '../platform/i18n'
import { selectedCount } from '../canvas/derived'
import { BASE } from '../canvas/layout'
import { useReel, type NodeOf } from '../canvas/store'
import { describeImages, describeLinked, textToMusic, textToVideo } from './textActions'
import { pickFiles } from '../ui/files'
import { IconAudio, IconChevronRight, IconImage, IconText, IconVideo } from '../ui/icons'
import { FormatBar, RichModal, RichText } from '../storyboard/ui/RichText'
import { Failure, Running } from './JobStatus'
import { NodeShell } from './NodeShell'
import { ImportButton, TextTools } from './TextTools'

function Versions({ node }: { node: NodeOf<'text'> }) {
  const patch = useReel((s) => s.patch)
  const { text } = node.data
  const versions = node.data.versions ?? []
  const at = versions.indexOf(text)
  const list = at < 0 ? [...versions, text] : versions
  const i = at < 0 ? list.length - 1 : at
  const go = (step: number) => patch(node.id, { versions: list, text: list[(i + step + list.length) % list.length] })
  return (
    <div className="cr-pager nodrag">
      <button onClick={() => go(-1)} style={{ transform: 'scaleX(-1)' }}><IconChevronRight /></button>
      <span>{i + 1}/{list.length}</span>
      <button onClick={() => go(1)}><IconChevronRight /></button>
    </div>
  )
}

export function TextNode(props: NodeProps<NodeOf<'text'>>) {
  const node = props as unknown as NodeOf<'text'>
  const patch = useReel((s) => s.patch)
  const editor = useRef<HTMLDivElement>(null)
  const [writing, setWriting] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const alone = useReel((s) => selectedCount(s.nodes) === 1)
  const empty = !node.data.text && !writing && !node.data.job

  const describeImage = async () => { if (!describeLinked(node.id)) describeImages(node.id, await pickFiles('image/*', false)) }
  const toVideo = () => textToVideo(node.id)
  const toMusic = () => textToMusic(node.id)

  return (
    <NodeShell node={node} width={BASE} height={BASE}>
      <div className="cr-text-node" style={{ background: node.data.bg }}>
        <RichText value={node.data.text} editor={editor} onChange={(text) => patch(node.id, { text })} onFocus={() => setWriting(true)} onBlur={() => setWriting(false)} />
      </div>
      {empty && !node.data.error && (
        <div className="cr-empty cr-text-try">
          <div className="cr-empty-icon"><IconText size={56} /></div>
          <div className="cr-empty-try">{t('node.try')}</div>
          <button className="cr-empty-action nodrag" onClick={() => { setWriting(true); setTimeout(() => editor.current?.focus()) }}><IconText size={16} />{t('text.write')}</button>
          <button className="cr-empty-action nodrag" onClick={toVideo}><IconVideo size={16} />{t('text.toVideo')}</button>
          <button className="cr-empty-action nodrag" onClick={() => void describeImage()}><IconImage size={16} />{t('text.describe')}</button>
          <button className="cr-empty-action nodrag" onClick={toMusic}><IconAudio size={16} />{t('text.toMusic')}</button>
          <ImportButton node={node} className="cr-empty-action" />
        </div>
      )}
      {(node.data.versions?.length ?? 0) > 1 && !node.data.job && <Versions node={node} />}
      <Running node={node} />
      <Failure node={node} covered={!empty} />
      {/* mounted only while shown: a hidden NodeToolbar still re-renders on every pan / zoom frame */}
      {!!props.selected && alone && !node.data.job && (
        <TopToolbar offset={40} isVisible className="cr-nt nodrag nopan nowheel">
          <FormatBar node={node} editor={editor} onExpand={() => setExpanded(true)} />
          <TextTools node={node} />
        </TopToolbar>
      )}
      {expanded && <RichModal node={node} onClose={() => setExpanded(false)} />}
    </NodeShell>
  )
}
