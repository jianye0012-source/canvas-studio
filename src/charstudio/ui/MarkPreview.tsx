import { useEffect, useRef, useState } from 'react'

import { decals, useStudioMarks } from '../marks'
import { MarkRenderer } from '../marksGl'

const fail = () => useStudioMarks.setState({ flat: true, live: false })

export function MarkPreview() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const surface = useStudioMarks((s) => s.surface)
  const items = useStudioMarks((s) => s.items)
  const [renderer, setRenderer] = useState<MarkRenderer | null>(null)
  useEffect(() => {
    if (!surface) return
    let r: MarkRenderer
    try {
      r = new MarkRenderer(canvas.current!)
    } catch {
      return fail()
    }
    let live = true
    r.load(surface).then(() => { if (live) setRenderer(r) }).catch(() => { if (live) fail() })
    return () => {
      live = false
      setRenderer(null)
      useStudioMarks.setState({ live: false })
      r.dispose()
    }
  }, [surface])
  useEffect(() => {
    if (!renderer) return
    let live = true
    let frame = 0
    renderer.prepare(items.map((m) => m.asset)).then(() => {
      if (!live) return
      frame = requestAnimationFrame(() => {
        const el = renderer.canvas
        const scale = Math.min(devicePixelRatio, renderer.size[0] / el.clientWidth)
        renderer.draw(decals(items, renderer.size), Math.round(el.clientWidth * scale), Math.round(el.clientHeight * scale))
        useStudioMarks.setState({ live: true })
      })
    }).catch(() => { if (live) fail() })
    return () => {
      live = false
      cancelAnimationFrame(frame)
    }
  }, [renderer, items])
  return <canvas key={surface?.photo} ref={canvas} className={`cr-p4s-preview${renderer ? '' : ' is-hidden'}`} aria-hidden="true" />
}
