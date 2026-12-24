import type { NodeProps } from '@xyflow/react'
import { Suspense, useState, type ReactNode } from 'react'
import { shownName } from '../canvas/derive'
import { fillWith } from '../canvas/fill'

import { t } from '../platform/i18n'
import { edgeTargets } from '../canvas/derived'
import { nodeSize } from '../canvas/layout'
import { rememberSize, sizeOf } from '../canvas/mediaSize'
import { previewUrl } from '../canvas/thumbs'
import { useZoomStep } from '../canvas/ui/useZoomStep'
import { audioToVideo, framesToVideo, imageToImage, upscaleImage } from '../generation/quickActions'
import { currentOutput, isEdit, nodeById, useReel, type NodeOf, type ReelNode } from '../canvas/store'
import { pickFiles, type Picked } from '../ui/files'
import { recordUploads } from '../library/uploads'
import { IconAudio, IconLayers, IconMic, IconSound, IconSpark, IconUpload, IconVideo, IconWand, KIND_ICONS } from '../ui/icons'
import { AUDIO_STARTS, startAs } from '../generation/modelSwitch'
import { longPreset } from '../generation/longVideo'
import { IconLong, LongProcessButton } from '../generation/ui/LongVideo'
import { MarkLayer } from '../generation/ui/Mark'
import { MissingSource, useSourceState } from './MissingSource'
import { IconHd } from '../tools/ui/icons'
import { useActiveTool } from '../tools/mode'
import { MODES } from '../tools/ui/tools'
import { ReplaceButton } from '../tools/image/ui/Replace'
import { CompareOriginal } from './CompareOriginal'
import { useUploads } from '../canvas/paste'
import { EditCard, FOLLOW_WIDTH, useFollowHeight } from '../timeline/EditCard'
import { AudioWave } from './AudioWave'
import { Failure, Running, Stale } from './JobStatus'
import { NodeShell } from './NodeShell'
import { Pager } from './Pager'
import { ResultStack } from './ResultStack'
import { VideoPlayer } from './VideoPlayer'
import '../styles/audio.css'
import '../styles/canvas.css'

const picking = (accept: string, count: number, act: (node: ReelNode, files: Picked[]) => Promise<void> | void) => async (node: ReelNode) => {
  const files = recordUploads(await pickFiles(accept, count > 1))
  if (files.length) await act(node, files)
}

const AUDIO_ICONS: Record<string, ReactNode> = { speech: <IconMic size={16} />, music: <IconAudio size={16} />, sfx: <IconSound size={16} />, clone: <IconWand size={16} /> }

const ACTIONS: Record<'image' | 'video' | 'audio', [string, ReactNode, (node: ReelNode) => Promise<void>][]> = {
  image: [
    ['try.imageToImage', <IconUpload size={16} />, picking('image/*', 1, (node, [file]) => imageToImage(node, file))],
    ['try.upscaleImage', <IconHd />, picking('image/*', 1, (node, [file]) => upscaleImage(node, file))],
  ],
  video: [
    ['long.preset', <IconLong />, longPreset],
    ['try.firstLastFrame', <IconLayers size={16} />, picking('image/*', 2, (node, files) => framesToVideo(node, files, 2))],
    ['try.firstFrame', <IconSpark />, picking('image/*', 1, (node, files) => framesToVideo(node, files, 1))],
  ],
  audio: [
    ...AUDIO_STARTS.map(([purpose, model]): [string, ReactNode, (node: ReelNode) => Promise<void>] => [`try.audio.${purpose}`, AUDIO_ICONS[purpose], async (node) => startAs(node, model())]),
    ['try.audioToVideo', <IconVideo size={16} />, picking('audio/*', 1, (node, [file]) => audioToVideo(node, file))],
  ],
}

function Empty({ node }: { node: ReelNode }) {
  const kind = node.type as keyof typeof ACTIONS
  const Icon = KIND_ICONS[kind]
  const pending = useReel((s) => !!node.data.prompt.trim() || edgeTargets(s.edges).has(node.id))
  if (node.data.op) return <div className="cr-op-hint">{t('tb.opHint', shownName(node.data))}</div>
  return (
    <div className="cr-empty">
      <div className="cr-empty-icon"><Icon size={56} /></div>
      {!pending && <div className="cr-empty-try">{t('node.try')}</div>}
      <button className="cr-empty-action nodrag" onClick={() => void picking(`${kind}/*`, 1, (n, [file]) => fillWith(n.id, file))(nodeById(node.id)!)}><IconUpload size={16} />{t(`try.upload.${kind}`)}</button>
      {!pending && ACTIONS[kind].map(([key, icon, act]) => <button key={key} className="cr-empty-action nodrag" onClick={() => void act(nodeById(node.id)!)}>{icon}{t(key)}</button>)}
    </div>
  )
}

function Output({ node, src, width, onDims }: { node: ReelNode; src: string; width: number; onDims: (w: number, h: number) => void }) {
  const patch = useReel((s) => s.patch)
  // a tool drawing on the frame (marks, boxes, brush) needs its bottom edge, where the player's controls sit
  const tool = useActiveTool(node.id)
  const marking = !!tool && !!MODES[tool]?.layer
  const setAspect = (w: number, h: number) => {
    onDims(w, h)
    const aspect = w / h
    if (w && h && Math.abs((node.data.aspect ?? 0) - aspect) > 0.01) patch(node.id, { aspect })
  }
  if (node.type === 'video') return <VideoPlayer id={node.id} src={src} selected={!!node.selected} onMeta={setAspect} bar={!marking} />
  if (node.type === 'audio' && node.data.clips) {
    return (
      <div className="cr-clips">
        {node.data.outputs.map((clip, i) => <div key={`${clip}#${i}`} className="cr-clip"><AudioWave node={node} src={clip} tools={i === 0} /></div>)}
      </div>
    )
  }
  if (node.type === 'audio') return <AudioWave node={node} src={src} />
  return <Picture src={src} width={width} onSize={setAspect} />
}

function Picture({ src, width, onSize }: { src: string; width: number; onSize: (w: number, h: number) => void }) {
  const step = useZoomStep((s) => s.step)
  const [source, failed] = useSourceState(src)
  const shown = source === 'noPreview' ? src : previewUrl(src, width, step, devicePixelRatio)
  const loaded = (img: HTMLImageElement) => {
    if (shown !== src) return void sizeOf(src).then((size) => size && onSize(...size))
    rememberSize(src, img.naturalWidth, img.naturalHeight)
    onSize(img.naturalWidth, img.naturalHeight)
  }
  if (source === 'missing') return <MissingSource />
  return <img className="cr-media" src={shown} loading="lazy" decoding="async" draggable={false} onLoad={(e) => loaded(e.currentTarget)} onError={() => source === 'ok' && failed()} />
}

function Uploading({ src, kind }: { src: string; kind: string }) {
  return (
    <div className="cr-uploading">
      {kind === 'image' ? <img className="cr-media" src={src} /> : kind === 'video' ? <video className="cr-media" src={src} muted /> : null}
      <span><i className="cr-spinner cr-spinner-sm" />{t('upload.busy')}</span>
    </div>
  )
}

function ToolLayer({ node, src }: { node: ReelNode; src: string }) {
  const tool = useActiveTool(node.id)
  const Layer = tool ? MODES[tool]?.layer : undefined
  return Layer ? <Suspense fallback={null}><Layer node={node} src={src} /></Suspense> : null
}

export function MediaNode(props: NodeProps<NodeOf<'image' | 'video' | 'audio'>>) {
  const node = props as unknown as NodeOf<'image' | 'video' | 'audio'>
  const src = currentOutput(node)
  const [w, h] = nodeSize(node, src ? node.data.aspect ?? null : null)
  const [dims, setDims] = useState<{ src: string; size: string } | null>(null)
  const local = useUploads((s) => s[node.id])
  const follow = useFollowHeight(node.id)
  if (isEdit(node)) {
    const [ew, eh] = follow ? [FOLLOW_WIDTH, follow] : nodeSize(node, null)
    return (
      <NodeShell node={node} width={ew} height={eh}>
        <EditCard node={node} />
        <Running node={node} />
        <Failure node={node} covered />
      </NodeShell>
    )
  }
  return (
    <NodeShell node={node} width={w} height={h} info={dims?.src === src ? dims.size : undefined}>
      {src
        ? <Output node={node} src={src} width={w} onDims={(dw, dh) => setDims({ src, size: `${dw} × ${dh}` })} />
        : local ? <Uploading {...local} /> : !node.data.job && !node.data.error && <Empty node={node} />}
      {src && !node.data.job && <ToolLayer node={node} src={src} />}
      {src && node.type === 'image' && <MarkLayer node={node} />}
      {src && !node.data.job && !node.data.op && <ReplaceButton node={node} />}
      {src && <CompareOriginal node={node} src={src} />}
      <Running node={node} />
      {node.type === 'audio' ? !node.data.clips && <Pager node={node} /> : <ResultStack node={node as NodeOf<'image' | 'video'>} />}
      <Failure node={node} covered={!!src} />
      {node.type === 'video' && node.data.long && <LongProcessButton node={node} />}
      <Stale node={node} />
    </NodeShell>
  )
}
