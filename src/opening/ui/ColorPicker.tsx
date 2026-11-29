import { useEffect, useRef, useState, useSyncExternalStore } from 'react'

import { t } from '../../platform/i18n'
import { Popover } from '../../ui/Popover'
import { IconDropper } from './icons'

const KEY = 'comfyreel.opening.recentColors'
const BASE = ['#000000', '#ffffff']
const FALLBACK = ['#00ff00', '#b366ff', '#e6d5ff']

export const toHexa = (hex: string, alpha: number) => (alpha >= 100 ? hex : `${hex}${Math.round((alpha / 100) * 255).toString(16).padStart(2, '0')}`)

function parseHexa(value: string | undefined): { hex: string; alpha: number } | null {
  const m = value?.trim().match(/^#?([a-f\d]{6})([a-f\d]{2})?$/i)
  return m ? { hex: `#${m[1].toLowerCase()}`, alpha: m[2] ? Math.round((parseInt(m[2], 16) / 255) * 100) : 100 } : null
}

const listeners = new Set<() => void>()
let recent: string[] | null = null

function readRecent(): string[] {
  if (recent) return recent
  try { recent = JSON.parse(localStorage.getItem(KEY) ?? '[]') } catch { recent = [] }
  recent = [...recent!, ...FALLBACK].filter((c, i, all) => all.indexOf(c) === i).slice(0, 3)
  return recent
}

function remember(hex: string) {
  if (BASE.includes(hex)) return
  recent = [hex, ...readRecent().filter((c) => c !== hex)].slice(0, 3)
  try { localStorage.setItem(KEY, JSON.stringify(recent)) } catch { }
  listeners.forEach((l) => l())
}

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }

interface Props { label: string; title: string; value: string | null; fallback: string; onChange: (hex: string, alpha: number) => void; onClear?: () => void; onOpen?: () => void }

export function ColorButton({ label, title, value, fallback, onChange, onClear, onOpen }: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const swatches = useSyncExternalStore(subscribe, readRecent)
  const cur = parseHexa(value ?? undefined) ?? { hex: fallback, alpha: 100 }
  const [hex, setHex] = useState<string | null>(null)
  const [alpha, setAlpha] = useState<string | null>(null)
  const touched = useRef(false)
  useEffect(() => {
    if (!open && touched.current) {
      touched.current = false
      remember(cur.hex)
    }
  }, [open, cur.hex])
  const pick = (h: string, a = cur.alpha) => {
    touched.current = true
    onChange(h, a)
  }
  const drop = async () => {
    const Dropper = (window as unknown as { EyeDropper?: new () => { open: () => Promise<{ sRGBHex: string }> } }).EyeDropper
    if (!Dropper) return
    try { pick((await new Dropper().open()).sRGBHex.toLowerCase()) } catch { }
  }
  const shown = value && cur.alpha > 0 ? value : null
  return (
    <>
      <button ref={ref} className={`cr-op-swatch-btn${open ? ' is-active' : ''}`} title={label} onClick={() => { if (!open) onOpen?.(); setOpen(!open) }}>
        <span className="cr-op-swatch" style={{ background: shown ? `linear-gradient(${shown}, ${shown}), var(--op-checker)` : 'var(--op-checker)' }}>{!shown && <i />}</span>
      </button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-op-color">
        <header><b>{title}</b></header>
        <div className="cr-op-color-body">
          <input type="color" value={cur.hex} onChange={(e) => pick(e.target.value)} />
          <label className="cr-op-color-alpha">
            <input
              type="range"
              min={0}
              max={100}
              value={cur.alpha}
              style={{ background: `linear-gradient(90deg, transparent, ${cur.hex}), var(--op-checker)` }}
              onChange={(e) => onChange(cur.hex, Number(e.target.value))}
            />
          </label>
          <div className="cr-op-color-swatches">
            {onClear && <button className="cr-op-swatch is-none" title={t('op.textNone')} onClick={onClear}><i /></button>}
            {[...BASE, ...swatches].map((c) => <button key={c} className={`cr-op-swatch${cur.hex === c && shown ? ' is-on' : ''}`} style={{ background: c }} title={c} onClick={() => pick(c)} />)}
          </div>
          <div className="cr-op-color-fields">
            {'EyeDropper' in window && <button className="cr-op-icon" title={t('op.colorEyedropper')} onClick={() => void drop()}><IconDropper /></button>}
            <label>
              <span>#</span>
              <input
                value={hex ?? cur.hex.slice(1)}
                spellCheck={false}
                onFocus={() => setHex(cur.hex.slice(1))}
                onChange={(e) => setHex(e.target.value.replace(/[^a-f\d]/gi, '').slice(0, 6))}
                onBlur={() => {
                  const v = hex?.length === 3 ? hex.replace(/./g, (c) => c + c) : hex
                  if (v && /^[a-f\d]{6}$/i.test(v)) pick(`#${v.toLowerCase()}`)
                  setHex(null)
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              />
            </label>
            <label className="is-narrow">
              <input
                value={alpha ?? String(cur.alpha)}
                inputMode="numeric"
                onFocus={() => setAlpha(String(cur.alpha))}
                onChange={(e) => setAlpha(e.target.value.replace(/\D/g, '').slice(0, 3))}
                onBlur={() => {
                  if (alpha !== null && alpha !== '') onChange(cur.hex, Math.min(100, Number(alpha)))
                  setAlpha(null)
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
              />
              <span>%</span>
            </label>
          </div>
        </div>
      </Popover>
    </>
  )
}
