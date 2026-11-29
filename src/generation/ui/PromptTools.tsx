import { useRef, useState, type RefObject } from 'react'

import { gatherInputs } from '../generate'
import { t } from '../../platform/i18n'
import { ask } from '../../platform/llm'
import { fill } from '../../platform/prompt'
import { FILLERS } from '../../audio/speech'
import { useReel, type ReelNode } from '../../canvas/store'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { toastLlmError } from '../../ui/agentSettings'
import translatePrompt from '../prompts/translate.md?raw'
import { IconTranslate } from './icons'
import { insertAtCaret, promptMax } from './PromptBox'

const HAN = /[一-鿿]/
export const TRANSLATE_SYSTEM = fill(translatePrompt)

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function tokens(node: ReelNode): RegExp {
  const names = Object.values(gatherInputs(node).names).flat().sort((a, b) => b.length - a.length).map((n) => `@${escape(n)}`)
  return new RegExp(`(${[...names, '<#[\\d.]+#>', `\\((?:${Object.keys(FILLERS).map(escape).join('|')})\\)`].join('|')})`)
}

async function translate(node: ReelNode, prompt: string): Promise<string> {
  const target = HAN.test(prompt) ? 'English' : 'Simplified Chinese'
  const parts = prompt.split(tokens(node))
  const done = await Promise.all(parts.map(async (part, i) => {
    const text = part.trim()
    if (i % 2 || !text) return part
    const out = await ask(`Translate into ${target}:\n${text}`, TRANSLATE_SYSTEM)
    return part.replace(text, out || text)
  }))
  return done.join('')
}

export function TranslateButton({ node }: { node: ReelNode }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    const prompt = node.data.prompt
    if (!prompt.trim()) return toast(t('parity.optimize.empty'))
    setBusy(true)
    try {
      const out = await translate(node, prompt)
      if (out !== prompt) useReel.getState().patch(node.id, { prompt: out })
    } catch (e) {
      toastLlmError(e, String(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <button className={`cr-gen-icon${busy ? ' is-busy' : ''}`} title={t('gen.translate')} disabled={busy} onClick={() => void run()}>
      {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconTranslate />}
    </button>
  )
}

const PAUSES = [0.25, 0.5, 1, 1.5]

export function PauseChip({ node, area }: { node: ReelNode; area: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const insert = (s: number) => { setOpen(false); insertAtCaret(node, area.current, `<#${s}#>`) }
  return (
    <>
      <button ref={ref} className="cr-chip cr-chip-code" title={t('gen.pauseTip')} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}><code>{'<#>'}</code>{t('gen.pause')}</button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-zoom-menu cr-pause-menu">
        {PAUSES.map((s) => <button key={s} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(s)}>{s < 1 ? s : s.toFixed(1)}s</button>)}
      </Popover>
    </>
  )
}

export function FillerChip({ node, area }: { node: ReelNode; area: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const insert = (k: string) => {
    setOpen(false)
    insertAtCaret(node, area.current, `(${k})`)
    if (node.data.model !== '@speech') useReel.getState().patch(node.id, { model: '@speech' })
  }
  return (
    <>
      <button ref={ref} className="cr-chip cr-chip-code" title={t('filler.tip')} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}><code>()</code>{t('filler.label')}</button>
      <Popover anchor={ref.current} open={open} onClose={() => setOpen(false)} className="cr-zoom-menu cr-pause-menu">
        {Object.keys(FILLERS).map((k) => <button key={k} onMouseDown={(e) => e.preventDefault()} onClick={() => insert(k)}>{t(`filler.${k}`)}</button>)}
      </Popover>
    </>
  )
}

export function CharCount({ node }: { node: ReelNode }) {
  return <span className="cr-gen-count">{`${node.data.prompt.length}/${promptMax(node)}`}</span>
}
