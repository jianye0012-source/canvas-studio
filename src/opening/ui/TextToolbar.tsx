import { useRef, useState, type ReactNode } from 'react'

import { FontPicker } from '../../fonts/FontPicker'
import { t } from '../../platform/i18n'
import { useOpening } from '../store'
import type { TextItem, TextStyle } from '../../timeline/model'
import { IconChevron, IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { ColorButton, toHexa } from './ColorPicker'
import { IconLetterSpacing, IconLineHeight, IconSpacing } from './icons'

const WEIGHTS = ['Thin', 'Extra Light', 'Light', 'Regular', 'Medium', 'Semi Bold', 'Bold', 'Extra Bold', 'Black']
const SIZES = [16, 24, 32, 48, 64, 80, 96, 112, 128, 144, 192, 256]
const OVERLAY = { color: '#000000', opacity: 40 }

function Menu<T extends string | number>({ label, width, values, render, onPick }: { label: string; width: number; values: T[]; render: (v: T) => string; onPick: (v: T) => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <button ref={ref} className="cr-op-dd" style={{ width }} onClick={() => setOpen(!open)}><span>{label}</span><IconChevron size={16} /></button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-op-menu is-list">
        {values.map((v) => <button key={v} onClick={() => { setOpen(false); onPick(v) }}>{render(v)}</button>)}
      </Popover>
    </>
  )
}

function Num({ icon, title, value, onCommit }: { icon: ReactNode; title: string; value: string; onCommit: (v: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="cr-op-num" title={title}>
      {icon}
      <input
        value={draft ?? value}
        onFocus={() => setDraft(value)}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => { if (draft !== null) onCommit(draft); setDraft(null) }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
      />
    </label>
  )
}

export function TextToolbar({ item }: { item: TextItem }) {
  const overlay = useOpening((s) => s.overlay)
  const spacing = useRef<HTMLButtonElement>(null)
  const [spaceOpen, setSpaceOpen] = useState(false)
  const [size, setSize] = useState<string | null>(null)
  const s = item.style
  const set = (part: Partial<TextStyle>) => useOpening.setState((st) => ({ texts: st.texts.map((x) => (x.id === item.id ? { ...x, style: { ...x.style, ...part } } : x)) }))
  const stroked = s.strokeWidth > 0
  const pct = Math.round(((s.letterSpacing ?? 0) / s.fontSize) * 100)
  return (
    <div className="cr-op-textbar">
      <ColorButton
        label={t('op.textFill')}
        title={t('op.textFillColor')}
        value={s.color}
        fallback="#ffffff"
        onChange={(hex, a) => set({ color: toHexa(hex, a) })}
        onClear={() => set({ color: toHexa(s.color.slice(0, 7), 0) })}
      />
      <ColorButton
        label={t('op.textStroke')}
        title={t('op.textStrokeColor')}
        value={stroked ? s.strokeColor : null}
        fallback="#3d7bff"
        onChange={(hex, a) => set({ strokeColor: toHexa(hex, a), strokeWidth: s.strokeWidth || Math.max(1, Math.round(s.fontSize * 0.04)) })}
        onClear={() => set({ strokeWidth: 0 })}
      />
      <ColorButton
        label={t('op.toolMask')}
        title={t('op.toolMask')}
        value={overlay ? toHexa(overlay.color, overlay.opacity) : null}
        fallback={OVERLAY.color}
        onOpen={() => { if (!overlay) useOpening.setState({ overlay: OVERLAY }) }}
        onChange={(color, opacity) => useOpening.setState({ overlay: { color, opacity } })}
        onClear={() => useOpening.setState({ overlay: null })}
      />
      <i className="cr-op-sep" />
      <FontPicker className="cr-op-dd" width={126} value={s.fontFamily} onChange={(fontFamily) => set({ fontFamily })} />
      <Menu
        label={WEIGHTS[Math.round(s.fontWeight / 100) - 1] ?? 'Regular'}
        width={112}
        values={WEIGHTS.map((_, i) => (i + 1) * 100)}
        render={(w) => WEIGHTS[w / 100 - 1]}
        onPick={(fontWeight) => set({ fontWeight })}
      />
      <div className="cr-op-size">
        <input
          value={size ?? String(s.fontSize)}
          onFocus={() => setSize(String(s.fontSize))}
          onChange={(e) => setSize(e.target.value.replace(/\D/g, ''))}
          onBlur={() => { if (size && Number(size) >= 8) set({ fontSize: Math.min(1000, Number(size)) }); setSize(null) }}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        />
        <Menu label="" width={24} values={SIZES} render={String} onPick={(fontSize) => set({ fontSize })} />
      </div>
      <i className="cr-op-sep" />
      <button
        ref={spacing}
        className={`cr-op-icon${spaceOpen ? ' is-active' : ''}`}
        title={`${t('op.textLineHeight')} / ${t('op.textLetterSpacing')}`}
        onClick={() => setSpaceOpen(!spaceOpen)}
      >
        <IconSpacing />
      </button>
      <Popover anchor={spacing.current} open={spaceOpen} onClose={() => setSpaceOpen(false)} placement="top" className="cr-op-spacing">
        <Num
          icon={<IconLineHeight />}
          title={t('op.textLineHeight')}
          value={String(s.lineHeight ?? 1.2)}
          onCommit={(v) => {
            const n = Number(v)
            if (Number.isFinite(n) && v.trim()) set({ lineHeight: Math.min(3, Math.max(0.5, n)) })
          }}
        />
        <Num
          icon={<IconLetterSpacing />}
          title={t('op.textLetterSpacing')}
          value={`${pct}%`}
          onCommit={(v) => {
            const n = Number(v.replace('%', ''))
            if (Number.isFinite(n)) set({ letterSpacing: Math.round((Math.min(200, Math.max(-50, n)) / 100) * s.fontSize) })
          }}
        />
      </Popover>
      <i className="cr-op-sep" />
      <button
        className="cr-op-icon"
        title={t('home.delete')}
        onClick={() => useOpening.setState((st) => ({ texts: st.texts.filter((x) => x.id !== item.id), activeText: null }))}
      >
        <IconTrash size={18} />
      </button>
    </div>
  )
}
