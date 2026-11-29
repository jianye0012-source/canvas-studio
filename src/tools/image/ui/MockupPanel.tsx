import { useEffect, useRef, useState, type PointerEvent } from 'react'

import { derive } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { bakeToFile, designMask, findSurface } from '../mockup'
import { MockupRenderer, type Placement } from '../mockupGl'
import { currentOutput, useReel, type ReelNode } from '../../../canvas/store'
import { pickFiles } from '../../../ui/files'
import { useTool } from '../../mode'
import { Panel, ToolSlider } from '../../ui/Panel'
import '../../../styles/image-tools.css'

const VIEW = 340
const START: Placement = { x: 0.5, y: 0.5, scale: 0.4, rotation: 0, warp: 0.5 }

export function MockupPanel({ node, src }: { node: ReelNode; src: string }) {
  const close = useTool((s) => s.close)
  const [surface, setSurface] = useState<{ depth: string; mask: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [design, setDesign] = useState('')
  const [at, setAt] = useState(START)
  const [busy, setBusy] = useState(false)
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<MockupRenderer | null>(null)
  const dragging = useRef(false)
  const images = useReel((s) => s.nodes).filter((n) => n.id !== node.id && n.type === 'image' && currentOutput(n)).map((n) => currentOutput(n)!)
  const choices = design && !images.includes(design) ? [design, ...images] : images

  useEffect(() => {
    let live = true
    setSurface(null)
    setFailed(false)
    findSurface(src).then((s) => { if (live) setSurface(s) }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [src])

  useEffect(() => {
    if (!surface) return
    let live = true
    const r = renderer.current ?? (renderer.current = new MockupRenderer(canvas.current!))
    void r.load({ photo: src, ...surface, design }).then(() => {
      if (!live) return
      const [w, h] = r.size
      const k = VIEW / Math.max(w, h)
      const c = canvas.current!
      if (c.width !== Math.round(w * k)) [c.width, c.height] = [Math.round(w * k), Math.round(h * k)]
      r.draw(at)
    })
    return () => { live = false }
  }, [src, surface, design, at])

  const upload = async () => {
    const [file] = await pickFiles('image/*', false)
    if (file) setDesign(file.url)
  }
  const set = (patch: Partial<Placement>) => setAt((p) => ({ ...p, ...patch }))
  const point = (e: PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    set({ x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) })
  }
  const finish = async (blend: boolean) => {
    setBusy(true)
    try {
      const url = await bakeToFile({ photo: src, ...surface!, design }, at)
      const [w, h] = renderer.current!.size
      const op = blend ? { type: 'mockup' as const, baked: url, mask: await designMask(src, url) } : null
      derive(node, 'image', op ? { op, name: t('mockup.blendName') } : { outputs: [url], aspect: w / h, name: t('mockup.nodeName') }, blend)
      close()
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title={t('mockup.title')} className="cr-tp-mockup">
      <div className="cr-mockup-stage">
        <canvas
          ref={canvas}
          className={design ? 'is-movable' : ''}
          onPointerDown={(e) => { if (!design) return; e.currentTarget.setPointerCapture(e.pointerId); dragging.current = true; point(e) }}
          onPointerMove={(e) => { if (dragging.current) point(e) }}
          onPointerUp={() => { dragging.current = false }}
        />
        {!surface && <div className="cr-mockup-wait"><img src={src} /><span>{t(failed ? 'mockup.failed' : 'mockup.analyzing')}</span></div>}
      </div>
      <p className="cr-mockup-hint">{t(design ? 'mockup.dragHint' : 'mockup.hint')}</p>
      <div className="cr-mockup-grid">
        <button className="cr-mockup-add" onClick={() => void upload()}><b>+</b>{t('mockup.upload')}</button>
        {choices.map((url) => <button key={url} className={url === design ? 'is-active' : ''} onClick={() => setDesign(url)}><img src={url} /></button>)}
      </div>
      {design && (
        <>
          <ToolSlider label={t('mockup.size')} min={5} max={150} value={Math.round(at.scale * 100)} onChange={(v) => set({ scale: v / 100 })} shown={`${Math.round(at.scale * 100)}%`} />
          <ToolSlider
            label={t('mockup.angle')}
            min={-180}
            max={180}
            value={Math.round((at.rotation * 180) / Math.PI)}
            onChange={(v) => set({ rotation: (v * Math.PI) / 180 })}
            shown={`${Math.round((at.rotation * 180) / Math.PI)}°`}
          />
          <ToolSlider label={t('mockup.warp')} min={0} max={100} value={Math.round(at.warp * 100)} onChange={(v) => set({ warp: v / 100 })} shown={`${Math.round(at.warp * 100)}`} />
        </>
      )}
      <div className="cr-tp-foot">
        <button className="cr-tp-reset" disabled={!design || !surface || busy} onClick={() => void finish(false)}>{t('mockup.bake')}</button>
        <button className="cr-tp-go" disabled={!design || !surface || busy} onClick={() => void finish(true)}>{t('mockup.blend')}</button>
      </div>
    </Panel>
  )
}
