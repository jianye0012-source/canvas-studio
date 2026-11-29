import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import type { MaterialKind } from '../../generation/materials'
import type { Kind } from '../../generation/models'
import { IconEffectLib, IconMaterials, IconStyleLib } from '../../ui/assetIcons'
import { IconChevronRight, IconHistory, IconPerson, IconScissors, IconSearch, IconSpark, IconUpload, KIND_ICONS, stroke } from '../../ui/icons'
import { useMaterialModal } from './ToolbarMenus'
import '../../styles/canvas.css'

export type AddChoice = Kind | 'upload' | 'edit' | 'history' | 'library' | 'director' | 'breakdown'

const MARGIN = 12
const SUB_W = 180

const IconBreakdown = () => stroke(20, <><rect x="2.5" y="4" width="15" height="12" rx="2" /><path d="M2.5 7.5h15M2.5 12.5h15M6.5 4v3.5M10 4v3.5M13.5 4v3.5M6.5 12.5V16M10 12.5V16M13.5 12.5V16" /></>)

interface Props {
  at: { x: number; y: number }
  anchor?: 'above' | 'point'
  onPick: (choice: AddChoice) => void
  onClose: () => void
}

export function AddMenu({ at, anchor = 'point', onPick, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [query, setQuery] = useState<string | null>(null)
  const [sub, setSub] = useState<{ left: number; top: number } | null>(null)

  useLayoutEffect(() => {
    const r = ref.current!.getBoundingClientRect()
    const left = Math.min(Math.max(MARGIN, anchor === 'above' ? at.x - r.width / 2 : at.x), innerWidth - r.width - MARGIN)
    const top = anchor === 'above' ? at.y - r.height - 12 : Math.min(at.y, innerHeight - r.height - MARGIN)
    setPos({ left, top: Math.max(MARGIN, top) })
  }, [at, anchor])

  useEffect(() => {
    const down = (e: PointerEvent) => {
      const target = e.target as HTMLElement
      if (!ref.current?.contains(target) && !target.closest('[data-menu-toggle]')) onClose()
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('keydown', key)
    }
  }, [onClose])

  const q = query?.trim().toLowerCase() ?? ''
  const row = (choice: AddChoice, Icon: (p: { size?: number }) => ReactNode) => {
    const label = t(`add.${choice}`)
    if (q && !label.toLowerCase().includes(q)) return null
    return (
      <button key={choice} className="cr-menu-item" onMouseEnter={() => setSub(null)} onClick={() => onPick(choice)}>
        <span className="cr-add-icon"><Icon size={20} /></span><span>{label}</span>
      </button>
    )
  }
  const openSub = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    setSub({ left: r.right + SUB_W + 8 > innerWidth ? r.left - SUB_W - 8 : r.right + 8, top: r.top - 6 })
  }
  const openLib = (kind: MaterialKind) => {
    useMaterialModal.setState({ kind })
    onClose()
  }
  return createPortal(
    <div ref={ref} className="cr-popover cr-add-menu" style={pos ?? { visibility: 'hidden', left: 0, top: 0 }}>
      <div className="cr-add-head">
        {query === null
          ? <><h4>{t('add.title')}</h4><button title={t('add.search')} aria-label={t('add.search')} onClick={() => setQuery('')}><IconSearch /></button></>
          : <input className="cr-add-search" autoFocus placeholder={t('add.search')} value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />}
      </div>
      {row('text', KIND_ICONS.text)}
      {row('image', KIND_ICONS.image)}
      {row('video', KIND_ICONS.video)}
      {row('edit', IconScissors)}
      {row('director3d', KIND_ICONS.director3d)}
      {row('director', IconSpark)}
      {row('breakdown', IconBreakdown)}
      {row('audio', KIND_ICONS.audio)}
      {row('script', KIND_ICONS.script)}
      {row('memo', KIND_ICONS.memo)}
      {(!q || t('materials.title').toLowerCase().includes(q)) && (
        <button className="cr-menu-item" aria-haspopup="menu" aria-expanded={!!sub} onMouseEnter={(e) => openSub(e.currentTarget)} onClick={(e) => openSub(e.currentTarget)}>
          <span className="cr-add-icon"><IconMaterials size={20} /></span><span>{t('materials.title')}</span><span className="cr-gen-fill" /><IconChevronRight size={12} />
        </button>
      )}
      {sub && (
        <div className="cr-popover cr-add-sub" style={{ ...sub, width: SUB_W }} role="menu">
          <button className="cr-menu-item" onClick={() => openLib('style')}><span className="cr-add-icon"><IconStyleLib size={20} /></span>{t('toolbar.styleLib')}</button>
          <button className="cr-menu-item" onClick={() => openLib('effect')}><span className="cr-add-icon"><IconEffectLib size={20} /></span>{t('toolbar.effectLib')}</button>
        </div>
      )}
      <h4 className="cr-menu-title">{t('add.resources')}</h4>
      {row('upload', IconUpload)}
      {row('history', IconHistory)}
      {row('library', IconPerson)}
    </div>,
    document.body,
  )
}
