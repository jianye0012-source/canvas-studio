import { useRef, useState } from 'react'

import { t } from '../../platform/i18n'
import { toHtml } from '../../storyboard/richtext'
import { changeBlocks, editRun, reviewHunk, type Change } from '../screenplay'
import { IconArrowUp } from '../../ui/icons'
import { RichText } from '../../storyboard/ui/RichText'

function Run({ value, onChange }: { value: string; onChange: (md: string) => void }) {
  const editor = useRef<HTMLDivElement>(null)
  return <RichText className="cr-sp-rich" value={value} editor={editor} onChange={onChange} />
}

export function Review({ id, change, at }: { id: string; change: Change; at: number }) {
  const whole = change.before === undefined || change.after === undefined
  return (
    <div className="cr-sp-diff">
      {changeBlocks(change).map((b, i) => (b.hunk < 0 && !whole
        ? <Run key={`r${i}`} value={b.lines.map((l) => l.text).join('\n')} onChange={(md) => editRun(id, change.name, i, md)} />
        : (
          <div key={`h${i}`} data-hunk={b.hunk} className={`cr-sp-hunk cr-sp-rich${b.hunk === at ? ' is-at' : ''}`}>
            {b.lines.map((l, j) => <div key={j} className={`cr-sp-line is-${l.kind}`} dangerouslySetInnerHTML={{ __html: toHtml(l.text) }} />)}
            <div className="cr-sp-hunk-act">
              <button onClick={() => reviewHunk(id, change.name, b.hunk, false)}>{t('screenplay.reject')}</button>
              <button className="is-accept" onClick={() => reviewHunk(id, change.name, b.hunk, true)}>{t('screenplay.accept')}</button>
            </div>
          </div>
        )))}
    </div>
  )
}

export interface Picked { text: string; x: number; y: number }

export function SelectionAsk({ picked, onAdd, onSend }: { picked: Picked; onAdd: (instruction: string) => void; onSend: (instruction: string) => Promise<void> }) {
  const [value, setValue] = useState('')
  const [sending, setSending] = useState(false)
  const ready = !!value.trim() && !sending
  const send = () => {
    setSending(true)
    void onSend(value.trim()).finally(() => setSending(false))
  }
  return (
    <div className="cr-sp-ask" style={{ left: picked.x, top: picked.y }} onMouseDown={(e) => e.stopPropagation()}>
      <input
        value={value}
        readOnly={sending}
        placeholder={t('screenplay.askPlaceholder')}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && ready) send() }}
      />
      <span className="cr-sp-ask-rule" />
      <button className="cr-sp-ask-add" onClick={() => onAdd(value.trim())}>{t('screenplay.addToChat')}</button>
      <button className="cr-sp-ask-send" title={t('screenplay.send')} disabled={!ready} onClick={send}><IconArrowUp /></button>
    </div>
  )
}
