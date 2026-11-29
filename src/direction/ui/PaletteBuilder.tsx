import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'

import { currentOutput, useReel } from '../../canvas/store'
import { previewUrl } from '../../canvas/thumbs'
import { t } from '../../platform/i18n'
import { toast } from '../../ui/Toast'
import { IconUpload } from '../../ui/icons'
import { HARMONIES, harmony, harmonyAngles, hslHex, type Harmony } from '../color'
import type { Palette } from '../direction'
import { imagePalette } from '../extract'
import { savePalette } from '../userPalettes'
import { Tabs } from './frame'

const MODES = ['image', 'wheel'] as const

type Mode = typeof MODES[number]

const SWATCHES = 5
const DEFAULT = ['#1d3557', '#457b9d', '#a8dadc', '#f1faee', '#e63946']

const canvasImages = (s: ReturnType<typeof useReel.getState>) => JSON.stringify(
  s.nodes.filter((n) => n.type === 'image' && currentOutput(n)).slice(-12).map((n) => [n.id, n.data.name, currentOutput(n)]),
)

function FromImage({ onColors }: { onColors: (c: string[]) => void }) {
  const list = JSON.parse(useReel(canvasImages)) as [string, string, string][]
  const [busy, setBusy] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const run = async (key: string, src: string) => {
    setBusy(key)
    try {
      const swatches = await imagePalette(src, SWATCHES)
      if (swatches.length) onColors(swatches.map((s) => s.color))
    } catch {
      toast(t('dir.palette.extractFailed'), true)
    } finally {
      setBusy('')
    }
  }
  const upload = (f: File | undefined) => {
    if (!f) return
    const url = URL.createObjectURL(f)
    void run('upload', url).finally(() => URL.revokeObjectURL(url))
  }
  return (
    <div className="cr-dir-sources">
      <button className="cr-dir-source is-upload" aria-busy={busy === 'upload'} onClick={() => file.current?.click()}>
        <IconUpload size={18} /><span>{t('dir.palette.upload')}</span>
      </button>
      <input ref={file} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
      {list.map(([id, name, src]) => (
        <button key={id} className="cr-dir-source" aria-busy={busy === id} title={name} onClick={() => void run(id, src)}>
          <img src={previewUrl(src, 96, 1)} alt={name} loading="lazy" decoding="async" />
        </button>
      ))}
      {!list.length && <p className="cr-dir-empty">{t('dir.palette.noImages')}</p>}
    </div>
  )
}

function Wheel({ base, rule, onBase, onRule }: { base: [number, number, number]; rule: Harmony; onBase: (b: [number, number, number]) => void; onRule: (r: Harmony) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [h, s, l] = base
  const pointAt = (hue: number, sat: number) => ({ left: `${50 + 50 * sat * Math.sin((hue * Math.PI) / 180)}%`, top: `${50 - 50 * sat * Math.cos((hue * Math.PI) / 180)}%` })
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    if (e.type === 'pointermove' && !e.buttons) return
    const r = ref.current!.getBoundingClientRect()
    const dx = e.clientX - (r.left + r.width / 2)
    const dy = e.clientY - (r.top + r.height / 2)
    onBase([((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360, Math.min(1, Math.hypot(dx, dy) / (r.width / 2)), l])
  }
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 0.05], ArrowDown: [0, -0.05] }[e.key]
    if (!step) return
    e.preventDefault()
    onBase([(h + step[0] + 360) % 360, Math.min(1, Math.max(0, s + step[1])), l])
  }
  return (
    <div className="cr-dir-wheelbox">
      <div ref={ref} className="cr-dir-colorwheel" role="slider" tabIndex={0} aria-label={t('dir.palette.wheel')} aria-valuetext={hslHex(h, s, l)}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drag(e) }} onPointerMove={drag} onKeyDown={keys}>
        {harmonyAngles(rule).map((a) => <i key={a} className={a === 0 ? 'is-base' : ''} style={{ ...pointAt(h + a, s), background: hslHex(h + a, s, l) }} />)}
      </div>
      <label className="cr-dir-light">
        {t('dir.palette.lightness')}
        <input type="range" min={0.12} max={0.88} step={0.01} value={l} onChange={(e) => onBase([h, s, Number(e.target.value)])} />
      </label>
      <div className="cr-dir-rules" role="radiogroup" aria-label={t('dir.palette.rule')}>
        {HARMONIES.map((r) => <button key={r} role="radio" aria-checked={r === rule} className={r === rule ? 'is-active' : ''} onClick={() => onRule(r)}>{t(`dir.harmony.${r}`)}</button>)}
      </div>
    </div>
  )
}

export function PaletteBuilder({ start, onSaved }: { start?: string[]; onSaved: (p: Palette) => void }) {
  const [mode, setMode] = useState<Mode>('image')
  const [colors, setColors] = useState<string[]>(start?.length ? start.slice(0, SWATCHES) : DEFAULT)
  const [base, setBase] = useState<[number, number, number]>([210, 0.6, 0.45])
  const [rule, setRule] = useState<Harmony>('complementary')
  const [name, setName] = useState('')
  const fromWheel = (b: [number, number, number], r: Harmony) => {
    setBase(b)
    setRule(r)
    setColors(harmony(hslHex(...b), r))
  }
  const save = () => onSaved(savePalette(name.trim() || t('dir.palette.custom'), colors))
  return (
    <div className="cr-dir-builder">
      <Tabs value={mode} options={MODES} label={(v) => t(`dir.palette.mode.${v}`)} onChange={setMode} />
      {mode === 'image' ? <FromImage onColors={setColors} /> : <Wheel base={base} rule={rule} onBase={(b) => fromWheel(b, rule)} onRule={(r) => fromWheel(base, r)} />}
      <div className="cr-dir-swatches">
        {colors.map((c, i) => (
          <label key={i} className="cr-dir-swatch" style={{ background: c }} title={t('dir.palette.editColor')}>
            {i === 0 && <em>{t('dir.palette.main')}</em>}
            <input type="color" value={c} aria-label={`${t('dir.palette.editColor')} ${i + 1}`} onChange={(e) => setColors(colors.map((x, j) => (j === i ? e.target.value : x)))} />
            <code>{c}</code>
          </label>
        ))}
      </div>
      <div className="cr-dir-save">
        <input placeholder={t('dir.palette.name')} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />
        <button className="cr-dir-go" onClick={save}>{t('dir.palette.saveUse')}</button>
      </div>
    </div>
  )
}
