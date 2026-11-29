import { useState } from 'react'

import { t } from '../../platform/i18n'
import { modelOf } from '../../generation/models'
import { refDragProps } from '../../canvas/refDrag'
import { addToChat } from '../storyboard'
import { currentOutput, upstream, useReel, type ReelNode } from '../../canvas/store'
import { IconChat, IconPlay, KIND_ICONS } from '../../ui/icons'

interface Meta { w: number; h: number; duration: number }

function Thumb({ src, video }: { src: string; video: boolean }) {
  return video
    ? <><video src={src} muted preload="metadata" /><span className="cr-sb-thumb-play"><IconPlay size={12} /></span></>
    : <img src={src} loading="lazy" />
}

export function Strip({ node, onOpen }: { node: ReelNode; onOpen: (id: string) => void }) {
  const patch = useReel((s) => s.patch)
  useReel((s) => s.edges)
  const refs = upstream(node.id).filter((n) => (n.type === 'image' || n.type === 'video') && currentOutput(n))
  const { outputs, current } = node.data
  if (!refs.length && outputs.length < 2) return null
  return (
    <div className="cr-sb-strip" onClick={(e) => e.stopPropagation()}>
      {refs.map((r) => (
        <button key={r.id} className="cr-sb-thumb" title={t('storyboard.refDetail')} onClick={() => onOpen(r.id)}>
          <Thumb src={currentOutput(r)!} video={r.type === 'video'} />
        </button>
      ))}
      {refs.length > 0 && outputs.length > 1 && <span className="cr-sb-strip-sep" />}
      {outputs.length > 1 && outputs.map((src, i) => (
        <button key={src} className={`cr-sb-thumb${i === current ? ' is-active' : ''}`} title={t('storyboard.version', i + 1)} onClick={() => patch(node.id, { current: i })}>
          <Thumb src={src} video={node.type === 'video'} />
        </button>
      ))}
    </div>
  )
}

export function Placeholder({ node }: { node: ReelNode }) {
  const Icon = KIND_ICONS[node.type!]
  const state = node.data.job ? t('node.generating') : node.data.error ? t('storyboard.failed') : t('storyboard.pending')
  return <div className="cr-sb-placeholder"><Icon size={24} /><span>{state}</span></div>
}

export function Item({ node, onOpen }: { node: ReelNode; onOpen: (id: string) => void }) {
  const [meta, setMeta] = useState<Meta | null>(null)
  const src = currentOutput(node)
  const model = node.data.genKey && !node.data.op ? modelOf(node.data.model)?.label : ''
  const duration = node.type === 'video' && (meta?.duration ? Math.round(meta.duration) : node.data.genKey && node.data.settings.duration)
  return (
    <div className="cr-sb-item" {...refDragProps(node.id)} onClick={() => onOpen(node.id)}>
      <div className="cr-sb-label">
        <span className="cr-sb-name">{node.data.name}</span>
        <button className="cr-sb-chat" title={t('storyboard.addToChat')} onClick={(e) => { e.stopPropagation(); addToChat(node.id) }}><IconChat />{t('storyboard.chat')}</button>
      </div>
      <div className={`cr-sb-media${src ? '' : ' is-empty'}`}>
        {src && node.type === 'image' && <img src={src} loading="lazy" draggable={false} onLoad={(e) => setMeta({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight, duration: 0 })} />}
        {src && node.type === 'video' && (
          <>
            <video
              src={src}
              muted
              preload="metadata"
              onMouseEnter={(e) => void e.currentTarget.play().catch(() => {})}
              onMouseLeave={(e) => e.currentTarget.pause()}
              onLoadedMetadata={(e) => setMeta({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight, duration: e.currentTarget.duration })}
            />
            <span className="cr-sb-play"><IconPlay /></span>
          </>
        )}
        {!src && <Placeholder node={node} />}
      </div>
      <div className="cr-sb-chips">
        {model && <span>{model}</span>}
        {duration ? <span>{t('storyboard.seconds', duration)}</span> : null}
        {meta && meta.w > 0 && <span>{meta.w} × {meta.h}</span>}
      </div>
      <Strip node={node} onOpen={onOpen} />
    </div>
  )
}
