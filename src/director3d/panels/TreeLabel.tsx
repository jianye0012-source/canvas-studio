import { useRef, useState } from 'react'

/** A tree label that turns into a text box on a double click: Enter or leaving the box keeps the new name, Esc drops it. */
export function TreeLabel({ text, onRename }: { text: string; onRename: (label: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  // the box can blur once more as it unmounts, after Enter or Esc already closed it
  const closed = useRef(false)
  if (draft === null) {
    return <span className="d3-tree-label" onDoubleClick={(e) => { e.stopPropagation(); closed.current = false; setDraft(text) }}>{text}</span>
  }
  const close = (keep: boolean) => {
    if (closed.current) return
    closed.current = true
    const label = draft.trim()
    if (keep && label && label !== text) onRename(label)
    setDraft(null)
  }
  return (
    <input
      className="d3-tree-rename"
      autoFocus
      onFocus={(e) => e.target.select()}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={() => close(true)}
      onClick={(e) => e.stopPropagation()}
      onDoubleClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'Enter') close(true)
        else if (e.key === 'Escape') close(false)
      }}
    />
  )
}
