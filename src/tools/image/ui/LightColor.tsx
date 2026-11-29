import { useRef, useState, type PointerEvent } from 'react'

import { Popover } from '../../../ui/Popover'
import '../../../styles/image-tools.css'

type Hsv = [number, number, number]

const HEX = /^#[0-9a-f]{6}$/i

function toHsv(hex: string): Hsv {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, max ? d / max : 0, max]
}

function toHex([h, s, v]: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, '0')
  }
  return `#${f(5)}${f(3)}${f(1)}`
}

export function LightColor({ value, active, onChange, onActivate }: { value: string; active: boolean; onChange: (hex: string) => void; onActivate: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState(value)
  const [hsv, setHsv] = useState<Hsv>(() => toHsv(value))
  const set = (next: Hsv) => {
    setHsv(next)
    const hex = toHex(next)
    setText(hex)
    onChange(hex)
  }
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointerdown') e.currentTarget.setPointerCapture(e.pointerId)
    else if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
    const r = e.currentTarget.getBoundingClientRect()
    set([hsv[0], Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), 1 - Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))])
  }
  const commit = () => {
    if (HEX.test(text)) set(toHsv(text.toLowerCase()))
    else setText(value)
  }
  return (
    <>
      <button
        ref={ref}
        className={`cr-light-swatch${active ? '' : ' is-none'}`}
        style={active ? { background: value } : undefined}
        onClick={() => { if (!open) { setHsv(toHsv(value)); setText(value); onActivate() } setOpen(!open) }}
      />
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-lc">
        <div className="cr-lc-sv" style={{ backgroundColor: `hsl(${hsv[0]} 100% 50%)` }} onPointerDown={pick} onPointerMove={pick}>
          <span style={{ left: `${hsv[1] * 100}%`, top: `${(1 - hsv[2]) * 100}%` }} />
        </div>
        <input className="cr-lc-hue" type="range" min={0} max={360} value={hsv[0]} onChange={(e) => set([Number(e.target.value), hsv[1], hsv[2]])} />
        <div className="cr-lc-row">
          <i style={{ background: value }} />
          <input value={text} maxLength={7} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit() }} />
        </div>
      </Popover>
    </>
  )
}
