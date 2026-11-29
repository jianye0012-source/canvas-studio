import { useEffect, useRef, useState } from 'react'

import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import type { ReelNode } from '../../../canvas/store'
import { IconKeyboard, IconMagnet, stroke } from '../../../ui/icons'
import { ClipBar, type Range } from './ClipBar'
import { useLength } from './ClipPanels'
import { useTool } from '../../mode'
import { Go, Panel } from '../../ui/Panel'
import '../../../styles/video-tools.css'

const MIN = 1
const round = (v: number) => Math.round(v * 10) / 10

const IconLoop = ({ size = 16 }: { size?: number }) => stroke(size, <path d="M4 9V8a3 3 0 013-3h9l-2.5-2.5M16 11v1a3 3 0 01-3 3H4l2.5 2.5" />)

const KEYS: [string, string[], string?][] = [
  ['trimk.move', ['←', '→']],
  ['trimk.resize', ['↑', '↓']],
  ['trimk.inOut', ['I', 'O']],
  ['trimk.exit', ['Esc']],
  ['trimk.precise', ['Shift'], 'trimk.hold'],
  ['trimk.fast', ['Ctrl', '+', '↑', '↓']],
  ['trimk.play', ['Space']],
  ['trimk.confirm', ['Enter']],
]

const videoOf = (id: string) => document.querySelector<HTMLVideoElement>(`.react-flow__node[data-id="${id}"] video`)

function useLoop(id: string, range: Range, on: boolean) {
  const at = useRef(range)
  at.current = range
  useEffect(() => {
    if (!on) return
    let frame = 0
    const tick = () => {
      const v = videoOf(id)
      if (v && !v.paused && v.currentTime >= at.current[1]) v.currentTime = at.current[0]
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [id, on])
}

function useShift() {
  const [held, setHeld] = useState(false)
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Shift') setHeld(e.type === 'keydown') }
    document.addEventListener('keydown', key)
    document.addEventListener('keyup', key)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('keyup', key) }
  }, [])
  return held
}

export function TrimVideoPanel({ node, src }: { node: ReelNode; src: string }) {
  const length = useLength(src)
  const close = useTool((s) => s.close)
  const [range, setRange] = useState<Range>([0, 0])
  const [snap, setSnap] = useState(false)
  const [loop, setLoop] = useState(true)
  const [help, setHelp] = useState(false)
  const shift = useShift()
  useEffect(() => setRange([0, round(Math.min(length, Math.max(length / 3, MIN)))]), [length])
  useLoop(node.id, range, loop)
  const [start, end] = range
  const ready = length > 0 && end > start
  const confirm = () => { close(); deriveOp(node, { type: 'trimVideo', start, duration: end - start }, label('pav.clipName'), 'video') }
  const keys = useRef({ range, confirm, close, ready })
  keys.current = { range, confirm, close, ready }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const { range: [a, b], confirm, close, ready } = keys.current
      const step = e.ctrlKey || e.metaKey ? 1 : 0.1
      const v = videoOf(node.id)
      const seek = (at: number) => { if (v) v.currentTime = at }
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return }
      if (!ready) return
      if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); confirm(); return }
      if (e.key === ' ') {
        e.preventDefault()
        e.stopPropagation()
        if (v) void (v.paused ? v.play() : v.pause())
        return
      }
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'i', 'I', 'o', 'O'].includes(e.key)) return
      e.preventDefault()
      e.stopPropagation()
      const span = b - a
      if (e.key === 'i' || e.key === 'I') { if (v) setRange([round(Math.min(v.currentTime, b - MIN)), b]); return }
      if (e.key === 'o' || e.key === 'O') { if (v) setRange([a, round(Math.max(v.currentTime, a + MIN))]); return }
      if (e.key === 'ArrowLeft') {
        const s = Math.max(0, a - step)
        setRange([round(s), round(s + span)])
        seek(s)
      } else if (e.key === 'ArrowRight') {
        const f = Math.min(length, b + step)
        setRange([round(f - span), round(f)])
        seek(f - span)
      } else if (e.key === 'ArrowUp') setRange([a, round(Math.max(a + MIN, b - step))])
      else setRange([a, round(Math.min(length, b + step))])
    }
    document.addEventListener('keydown', key, true)
    return () => document.removeEventListener('keydown', key, true)
  }, [node.id, length])
  const seek = (at: number) => { const v = videoOf(node.id); if (v) v.currentTime = at }
  return (
    <Panel title={t('tb.video.clip')} className="cr-tp-video">
      <ClipBar id={node.id} src={src} length={length} ranges={[range]} max={1} min={Math.min(MIN, length)} snap={snap} grid={shift} onSeek={seek} onChange={([r]) => setRange(r)} />
      <div className="cr-clipbar-info"><span>{start.toFixed(1)}s – {end.toFixed(1)}s</span><span>{t('tools.trimLength', (end - start).toFixed(1), length.toFixed(1))}</span></div>
      <div className="cr-trim-tools">
        <button className={help ? 'is-active' : ''} title={t('trimk.title')} onClick={() => setHelp(!help)}><IconKeyboard /></button>
        <button className={snap ? 'is-active' : ''} title={t(snap ? 'trimk.snapOff' : 'trimk.snapOn')} disabled={!ready} onClick={() => setSnap(!snap)}><IconMagnet /></button>
        <button className={loop ? 'is-active' : ''} title={t(loop ? 'trimk.loopOff' : 'trimk.loopOn')} disabled={!ready} onClick={() => setLoop(!loop)}><IconLoop /></button>
      </div>
      {help && (
        <dl className="cr-trim-keys">
          {KEYS.map(([label, keys, prefix]) => (
            <div key={label}><dt>{t(label)}</dt><dd>{prefix && <em>{t(prefix)}</em>}{keys.map((k, i) => (k === '+' ? <em key={i}>+</em> : <kbd key={i}>{k}</kbd>))}</dd></div>
          ))}
        </dl>
      )}
      <Go label={t('trimk.confirm')} disabled={!ready} onClick={confirm} />
    </Panel>
  )
}
