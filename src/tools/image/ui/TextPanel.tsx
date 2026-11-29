import { useEffect, useState } from 'react'

import { deriveOp, label } from '../../../canvas/derive'
import { t } from '../../../platform/i18n'
import { ask } from '../../../platform/llm'
import { fill } from '../../../platform/prompt'
import type { ReelNode } from '../../../canvas/store'
import { useTool } from '../../mode'
import { Go, Panel } from '../../ui/Panel'
import ocr from '../prompts/ocr.md?raw'

export const OCR_PROMPT = fill(ocr)
const OCR_SYSTEM = 'You are a precise OCR engine.'

const reads = new Map<string, Promise<string[]>>()

function readText(src: string): Promise<string[]> {
  if (!reads.has(src)) {
    const job = ask(OCR_PROMPT, OCR_SYSTEM, [src]).then((text) => [...new Set(text.split('\n').map((l) => l.trim()).filter(Boolean))])
    job.catch(() => reads.delete(src))
    reads.set(src, job)
  }
  return reads.get(src)!
}

export function TextPanel({ node, src }: { node: ReelNode; src: string }) {
  const close = useTool((s) => s.close)
  const [lines, setLines] = useState<string[] | null>(null)
  const [edits, setEdits] = useState<string[]>([])
  const [error, setError] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  useEffect(() => {
    let alive = true
    readText(src).then((found) => { if (alive) { setLines(found); setEdits(found) } }, (e) => alive && setError(e instanceof Error ? e.message : String(e)))
    return () => { alive = false }
  }, [src])
  const changes: [string, string][] = lines?.length
    ? lines.flatMap((line, i) => (edits[i]?.trim() && edits[i].trim() !== line ? [[line, edits[i].trim()] as [string, string]] : []))
    : from.trim() && to.trim() ? [[from.trim(), to.trim()]] : []
  const go = () => {
    close()
    deriveOp(node, { type: 'replaceText', edits: changes }, label('textEdit.title'))
  }
  return (
    <Panel title={t('textEdit.title')} className="cr-tp-video">
      {!lines && !error && <div className="cr-tp-note"><span className="cr-spinner cr-spinner-sm" />{t('textEdit.reading')}</div>}
      {error && <div className="cr-tp-note is-error">{error}</div>}
      {lines?.map((line, i) => (
        <label key={line} className="cr-tp-textline">
          <small>{line}</small>
          <input className="cr-side-search" value={edits[i] ?? ''} onChange={(e) => setEdits(edits.map((v, j) => (j === i ? e.target.value : v)))} />
        </label>
      ))}
      {(lines?.length === 0 || error) && (
        <>
          <input className="cr-side-search" placeholder={t('textEdit.from')} value={from} onChange={(e) => setFrom(e.target.value)} />
          <input className="cr-side-search" placeholder={t('textEdit.to')} value={to} onChange={(e) => setTo(e.target.value)} />
        </>
      )}
      <Go disabled={!changes.length} onClick={go} />
    </Panel>
  )
}
