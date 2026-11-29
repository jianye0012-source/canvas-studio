import { useEffect, useRef, type ReactNode } from 'react'

import { t } from '../../platform/i18n'
import { IconClose, IconMinus, IconPlus, stroke } from '../../ui/icons'
import { useUi } from './uiState'
import '../../styles/canvas.css'

const IconMouse = ({ wheel = false }: { wheel?: boolean }) => stroke(22, (
  <>
    <rect x="5.5" y="2.5" width="9" height="15" rx="4.5" />
    <path d={wheel ? 'M10 5v3.5' : 'M10 2.5v5.5M5.5 8h9'} strokeWidth={wheel ? 2 : 1.5} />
  </>
))
const IconPinch = () => stroke(22, <path d="M8.5 17.5l-3-3.8a1.2 1.2 0 011.8-1.6L9 13.8V7a1.2 1.2 0 012.4 0v4.5l3.3.6c1 .2 1.6 1 1.5 2l-.5 3.4M2.5 6.5l3-3M2.5 3.5h3v3M17.5 2.5l-3 3M14.5 5.5V2.5h3" />)
const IconSwipe = () => stroke(22, <path d="M7.5 17.5l-2.5-3.3a1.2 1.2 0 011.8-1.6l1.2 1.2V7.5a1.2 1.2 0 012.4 0V7a1.2 1.2 0 012.4 0v4.5l2.2.4c1 .2 1.6 1 1.5 2l-.5 3.6M8 2.5H3M5.5.5v4M3 2.5l2.5-2" />)
const IconBackspace = () => stroke(16, <path d="M7 4.5h9.5v11H7L2.5 10zM9.5 7.5l5 5M14.5 7.5l-5 5" />)

type Part = string | ReactNode

const PLUS = '+'

function Keys({ parts }: { parts: Part[] }) {
  return (
    <span className="cr-keys">
      {parts.map((p, i) => (p === PLUS
        ? <span key={i} className="cr-keys-plus">+</span>
        : typeof p === 'string' ? <kbd key={i} className="cr-keycap">{p}</kbd> : <span key={i} className="cr-keys-raw">{p}</span>))}
    </span>
  )
}

const cap = (icon: ReactNode) => <kbd className="cr-keycap">{icon}</kbd>
const text = (key: string) => <span className="cr-keys-text">{t(key)}</span>

function sections(): [string, [string, Part[]][]][] {
  return [
    ['keys.create', [
      ['keys.group', ['Ctrl/Alt', PLUS, 'G']],
      ['keys.ungroup', ['Ctrl/Alt', PLUS, 'Shift', PLUS, 'G']],
      ['keys.mergeGroups', ['Ctrl', PLUS, 'Alt', PLUS, 'G']],
      ['keys.connect', ['Ctrl', PLUS, 'L']],
      ['keys.cancelConnect', ['Esc']],
      ['keys.duplicate', ['Ctrl', PLUS, 'D']],
      ['keys.generate', ['Ctrl', PLUS, 'Enter']],
      ['keys.newNode', ['Tab']],
      ['keys.altDrag', ['Alt', text('keys.dragNode')]],
      ['keys.stamp', ['Ctrl', 'Alt', text('keys.drag')]],
    ]],
    ['keys.zoom', [
      ['keys.zoomIn', ['Ctrl', PLUS, cap(<IconPlus size={16} />)]],
      ['keys.zoomOut', ['Ctrl', PLUS, cap(<IconMinus size={16} />)]],
      ['keys.fit', ['Ctrl', PLUS, '0']],
      ['keys.touchpad', [<IconPinch />]],
      ['keys.mouse', ['Ctrl', <IconMouse wheel />]],
    ]],
    ['keys.pan', [
      ['keys.keyboard', ['Space', <IconMouse />]],
      ['keys.touchpad', [<IconSwipe />]],
      ['keys.mouse', [<IconMouse wheel />]],
      ['keys.move', ['V']],
      ['keys.hand', ['H']],
      ['keys.tidy', ['Alt', PLUS, 'Shift', PLUS, 'F']],
    ]],
    ['keys.other', [
      ['keys.undo', ['Ctrl', PLUS, 'Z']],
      ['keys.redo', ['Ctrl', PLUS, 'Shift', PLUS, 'Z']],
      ['keys.search', ['Ctrl', PLUS, 'F']],
      ['keys.copy', ['Ctrl', PLUS, 'C']],
      ['keys.paste', ['Ctrl', PLUS, 'V']],
      ['keys.selectAll', ['Ctrl', PLUS, 'A']],
      ['keys.delete', [cap(<IconBackspace />)]],
    ]],
  ]
}

export function ShortcutsDialog() {
  const open = useUi((s) => s.shortcuts)
  const setOpen = useUi((s) => s.setShortcuts)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    const down = (e: PointerEvent) => {
      const el = e.target as Element
      if (!ref.current?.contains(el) && !el.closest('[data-shortcuts-toggle]')) setOpen(false)
    }
    document.addEventListener('keydown', key)
    document.addEventListener('pointerdown', down, true)
    return () => {
      document.removeEventListener('keydown', key)
      document.removeEventListener('pointerdown', down, true)
    }
  }, [open, setOpen])
  if (!open) return null
  return (
    <div ref={ref} className="cr-keys-panel" role="dialog" aria-label={t('toolbar.shortcuts')}>
      <button className="cr-keys-close" aria-label={t('keys.close')} title={t('keys.close')} onClick={() => setOpen(false)}><IconClose size={18} /></button>
      {sections().map(([title, rows], i) => (
        <section key={title} className={i ? 'has-rule' : ''}>
          <h3>{t(title)}</h3>
          {rows.map(([label, parts]) => <div key={label} className="cr-keys-row"><span>{t(label)}</span><Keys parts={parts} /></div>)}
        </section>
      ))}
    </div>
  )
}
