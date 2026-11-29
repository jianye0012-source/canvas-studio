import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../platform/i18n'
import { applyShortcut, toHtml, toMarkdown } from '../richtext'
import { useReel, type NodeOf } from '../../canvas/store'
import { IconBullets, IconClose, IconCopy, IconExpand, IconMinus, IconNoColor, IconNumbers, IconPilcrow } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import '../../styles/storyboard.css'

const COLORS = ['#4a2e2e', '#4a3f26', '#2c4532', '#26404a', '#302c4a', '#462a44']

interface EditorProps {
  value: string
  onChange: (md: string) => void
  editor: RefObject<HTMLDivElement | null>
  className?: string
  onFocus?: () => void
  onBlur?: () => void
}

export function RichText({ value, onChange, editor, className = '', onFocus, onBlur }: EditorProps) {
  const last = useRef<string | null>(null)
  useLayoutEffect(() => {
    if (value === last.current) return
    last.current = value
    editor.current!.innerHTML = value ? toHtml(value) : ''
  }, [value, editor])
  const emit = () => {
    const md = toMarkdown(editor.current!)
    last.current = md
    onChange(md)
  }
  return (
    <div
      ref={editor}
      className={`cr-rich nodrag nopan nowheel ${className}`}
      contentEditable
      suppressContentEditableWarning
      data-empty={!value}
      data-placeholder={t('rich.placeholder')}
      onFocus={() => { document.execCommand('defaultParagraphSeparator', false, 'p'); onFocus?.() }}
      onBlur={onBlur}
      onInput={(e) => {
        const input = e.nativeEvent as InputEvent
        if (input.inputType === 'insertText') applyShortcut(editor.current!)
        emit()
      }}
      onPaste={(e) => {
        e.preventDefault()
        document.execCommand('insertHTML', false, toHtml(e.clipboardData.getData('text/plain')))
      }}
    />
  )
}

function Tool({ title, active, onRun, children }: { title: string; active?: boolean; onRun: () => void; children: ReactNode }) {
  return <button className={`cr-rich-tool${active ? ' is-active' : ''}`} title={title} onMouseDown={(e) => e.preventDefault()} onClick={onRun}>{children}</button>
}

const BLOCK_TOOLS = ['h1', 'h2', 'h3'] as const

export function FormatBar({ node, editor, onExpand }: { node: NodeOf<'text' | 'memo'>; editor: RefObject<HTMLDivElement | null>; onExpand?: () => void }) {
  const patch = useReel((s) => s.patch)
  const colorRef = useRef<HTMLButtonElement>(null)
  const [colorOpen, setColorOpen] = useState(false)
  const [state, setState] = useState({ block: '', bold: false, italic: false, ul: false, ol: false })
  useEffect(() => {
    const update = () => {
      if (!editor.current?.contains(getSelection()?.anchorNode ?? null)) return
      const block = document.queryCommandValue('formatBlock').toLowerCase()
      setState({
        block,
        bold: !block.startsWith('h') && document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        ul: document.queryCommandState('insertUnorderedList'),
        ol: document.queryCommandState('insertOrderedList'),
      })
    }
    document.addEventListener('selectionchange', update)
    return () => document.removeEventListener('selectionchange', update)
  }, [editor])
  const exec = (command: string, value?: string) => {
    const el = editor.current!
    if (!el.contains(getSelection()?.anchorNode ?? null)) {
      el.focus()
      getSelection()!.selectAllChildren(el)
      getSelection()!.collapseToEnd()
    }
    document.execCommand(command, false, value)
  }
  return (
    <div className="cr-rich-bar">
      <button ref={colorRef} className="cr-rich-tool" title={t('rich.color')} onMouseDown={(e) => e.preventDefault()} onClick={() => setColorOpen(!colorOpen)}>
        {node.data.bg ? <span className="cr-rich-swatch" style={{ background: node.data.bg }} /> : <IconNoColor />}
      </button>
      <Popover anchor={colorRef.current} open={colorOpen} onClose={() => setColorOpen(false)} className="cr-rich-colors">
        <button title={t('rich.noColor')} onClick={() => { patch(node.id, { bg: undefined }); setColorOpen(false) }}><IconNoColor /></button>
        {COLORS.map((c) => (
          <button key={c} className={c === node.data.bg ? 'is-active' : ''} onClick={() => { patch(node.id, { bg: c }); setColorOpen(false) }}>
            <span className="cr-rich-swatch" style={{ background: c }} />
          </button>
        ))}
      </Popover>
      <span className="cr-nt-sep" />
      {BLOCK_TOOLS.map((h, i) => <Tool key={h} title={t(`rich.${h}`)} active={state.block === h} onRun={() => exec('formatBlock', state.block === h ? 'p' : h)}>H<sub>{i + 1}</sub></Tool>)}
      <Tool title={t('rich.paragraph')} active={state.block === 'p'} onRun={() => exec('formatBlock', 'p')}><IconPilcrow /></Tool>
      <span className="cr-nt-sep" />
      <Tool title={t('rich.bold')} active={state.bold} onRun={() => exec('bold')}><b>B</b></Tool>
      <Tool title={t('rich.italic')} active={state.italic} onRun={() => exec('italic')}><i>I</i></Tool>
      <span className="cr-nt-sep" />
      <Tool title={t('rich.bullets')} active={state.ul} onRun={() => exec('insertUnorderedList')}><IconBullets /></Tool>
      <Tool title={t('rich.numbers')} active={state.ol} onRun={() => exec('insertOrderedList')}><IconNumbers /></Tool>
      <span className="cr-nt-sep" />
      <Tool title={t('rich.divider')} onRun={() => exec('insertHorizontalRule')}><IconMinus /></Tool>
      <span className="cr-nt-sep" />
      <Tool title={t('rich.copy')} onRun={() => void navigator.clipboard.writeText(node.data.text)}><IconCopy /></Tool>
      {onExpand && <Tool title={t('rich.expand')} onRun={onExpand}><IconExpand /></Tool>}
    </div>
  )
}

export function RichModal({ node, onClose }: { node: NodeOf<'text' | 'memo'>; onClose: () => void }) {
  const patch = useReel((s) => s.patch)
  const editor = useRef<HTMLDivElement>(null)
  useEffect(() => editor.current?.focus(), [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    document.addEventListener('keydown', key)
    return () => document.removeEventListener('keydown', key)
  }, [onClose])
  return createPortal(
    <div className="cr-dialog-mask" onMouseDown={onClose}>
      <div className="cr-rich-modal" style={{ background: node.data.bg }} onMouseDown={(e) => e.stopPropagation()}>
        <header><b>{node.data.name}</b><span className="cr-gen-fill" /><button className="cr-sb-icon" title={t('storyboard.close')} onClick={onClose}><IconClose size={16} /></button></header>
        <FormatBar node={node} editor={editor} />
        <RichText className="cr-rich-large" value={node.data.text} editor={editor} onChange={(text) => patch(node.id, { text })} />
      </div>
    </div>,
    document.body,
  )
}
