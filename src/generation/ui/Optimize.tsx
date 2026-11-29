import { createPortal } from 'react-dom'
import { create } from 'zustand'

import { gatherInputs } from '../generate'
import { t } from '../../platform/i18n'
import { optimizePrompt } from '../../platform/llm'
import { nodeById, useReel, type ReelNode } from '../../canvas/store'
import { IconClose, IconCopy, IconWand } from '../../ui/icons'
import { toast } from '../../ui/Toast'
import { toastLlmError } from '../../ui/agentSettings'
import '../../styles/canvas.css'

interface State { loading: boolean; result: string; unviewed: boolean; open: boolean; run: number }

const BLANK: State = { loading: false, result: '', unviewed: false, open: false, run: 0 }

const useOptimize = create<Record<string, State>>(() => ({}))

const stateOf = (id: string) => useOptimize.getState()[id] ?? BLANK

const update = (id: string, part: Partial<State>) => useOptimize.setState({ [id]: { ...stateOf(id), ...part } })

async function optimize(id: string): Promise<boolean> {
  const node = nodeById(id)
  const prompt = node?.data.prompt.trim() ?? ''
  if (!node || !prompt) {
    toast(t('parity.optimize.empty'))
    return false
  }
  const run = stateOf(id).run + 1
  update(id, { loading: true, run })
  try {
    const result = (await optimizePrompt(prompt, gatherInputs(node).images)).trim()
    if (stateOf(id).run !== run) return false
    if (!result) throw new Error(t('parity.optimize.noResult'))
    update(id, { result, loading: false })
    return true
  } catch (e) {
    if (stateOf(id).run !== run) return false
    update(id, { loading: false })
    toastLlmError(e, t('parity.optimize.failed'))
    return false
  }
}

function close(id: string) {
  update(id, { open: false, loading: false, run: stateOf(id).run + 1 })
}

function ResultDialog({ node }: { node: ReelNode }) {
  const { loading, result } = useOptimize((s) => s[node.id] ?? BLANK)
  const copy = () => navigator.clipboard.writeText(result).then(() => toast(t('parity.optimize.copied')), () => toast(t('parity.optimize.copyFailed'), true))
  const fill = () => {
    useReel.getState().patch(node.id, { prompt: result })
    update(node.id, { result: '', unviewed: false })
    close(node.id)
  }
  const again = () => {
    update(node.id, { result: '' })
    void optimize(node.id)
  }
  return createPortal(
    <div className="cr-dialog-mask" onPointerDown={(e) => { if (e.target === e.currentTarget) close(node.id) }} onKeyDown={(e) => { if (e.key === 'Escape') close(node.id) }}>
      <section className="cr-optimize" role="dialog" aria-label={t('parity.optimize.title')}>
        <header>
          <b>{t('parity.optimize.title')}</b>
          <button disabled={loading || !result} title={t('parity.optimize.copy')} onClick={() => void copy()}><IconCopy size={14} /></button>
          <button title={t('parity.optimize.close')} onClick={() => close(node.id)}><IconClose size={12} /></button>
        </header>
        <div className="cr-optimize-body">{loading ? <span className="cr-optimize-wait"><span className="cr-spinner cr-spinner-sm" />{t('parity.optimize.generating')}</span> : result}</div>
        <footer>
          <button className="cr-optimize-again" disabled={loading} onClick={again}>{t('parity.optimize.again')}</button>
          <button className="cr-optimize-fill" disabled={loading || !result} title={t('parity.optimize.fillHint')} onClick={fill}>{t('parity.optimize.fill')}</button>
        </footer>
      </section>
    </div>,
    document.body,
  )
}

export function OptimizeButton({ node }: { node: ReelNode }) {
  const { loading, result, unviewed, open } = useOptimize((s) => s[node.id] ?? BLANK)
  const click = async () => {
    if (result) return update(node.id, { open: true, unviewed: false })
    if (await optimize(node.id) && !stateOf(node.id).open) {
      update(node.id, { unviewed: true })
      toast(t('parity.optimize.ready'))
    }
  }
  return (
    <>
      <button className={`cr-gen-icon cr-optimize-btn${open ? ' is-on' : ''}${loading ? ' is-busy' : ''}`} title={t('parity.optimize.button')} disabled={loading} onClick={() => void click()}>
        {loading ? <span className="cr-spinner cr-spinner-sm" /> : <IconWand />}
        {unviewed && <i className="cr-optimize-dot" />}
      </button>
      {open && <ResultDialog node={node} />}
    </>
  )
}
