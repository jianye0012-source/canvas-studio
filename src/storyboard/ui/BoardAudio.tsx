import { useState } from 'react'

import { t } from '../../platform/i18n'
import { refDragProps } from '../../canvas/refDrag'
import { currentOutput, type ReelNode } from '../../canvas/store'
import { IconAudio, IconPause, IconPlay } from '../../ui/icons'
import '../../styles/canvas.css'

function Row({ node, playing, onPlay, onOpen }: { node: ReelNode; playing: boolean; onPlay: (id: string | null) => void; onOpen: (id: string) => void }) {
  const [duration, setDuration] = useState(0)
  const src = currentOutput(node)
  return (
    <div className="cr-sb-row cr-ba-audio" {...refDragProps(node.id)} onClick={() => onOpen(node.id)}>
      <button className="cr-ba-play" disabled={!src} onClick={(e) => { e.stopPropagation(); onPlay(playing ? null : node.id) }}>
        {playing ? <IconPause size={12} /> : src ? <IconPlay size={12} /> : <IconAudio size={14} />}
      </button>
      <span className="cr-sb-name">{node.data.name}</span>
      {duration > 0 && <small>{t('storyboard.seconds', Math.round(duration))}</small>}
      {node.data.job && <span className="cr-spinner cr-spinner-sm" />}
      {src && (
        <audio
          src={src}
          preload="metadata"
          ref={(el) => { if (el && playing && el.paused) void el.play(); if (el && !playing && !el.paused) el.pause() }}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
          onEnded={() => onPlay(null)}
        />
      )}
    </div>
  )
}

export function AudioList({ list, onOpen }: { list: ReelNode[]; onOpen: (id: string) => void }) {
  const [playing, setPlaying] = useState<string | null>(null)
  if (!list.length) return <div className="cr-sb-empty">{t('ba.noAudio')}</div>
  return <div className="cr-sb-rows">{list.map((n) => <Row key={n.id} node={n} playing={playing === n.id} onPlay={setPlaying} onOpen={onOpen} />)}</div>
}
