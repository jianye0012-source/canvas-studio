import { useState } from 'react'
import { create } from 'zustand'

import { t } from '../../platform/i18n'
import { ask } from '../../platform/llm'
import { fill } from '../../platform/prompt'
import { nodeById, useReel, type ReelNode } from '../../canvas/store'
import { stroke } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { toast } from '../../ui/Toast'
import { agentFix } from '../../ui/agentSettings'
import directorStyle from '../prompts/director-style.md?raw'
import { selectOnly } from './pick'
import '../../styles/d3import.css'
import '../../styles/generation.css'

export const ROLES = [
  { key: 'observational', color: '#84a98c' },
  { key: 'noir', color: '#475569' },
  { key: 'oneTake', color: '#0ea5e9' },
  { key: 'kinetic', color: '#ef4444' },
  { key: 'contemplative', color: '#a3a380' },
  { key: 'productHero', color: '#f59e0b' },
  { key: 'intimate', color: '#d97786' },
  { key: 'storybook', color: '#a855f7' },
]

const IconDirection = ({ size = 16 }: { size?: number }) => stroke(size, <><path d="M3.5 8.5h13v8h-13z" /><path d="M3.5 8.5l1.2-4.6 12.3 1.2-.5 3.4M8 4.3l1.8 3.9M12.5 4.7l1.8 3.8" /></>)

export const systemFor = (role: string) => fill(directorStyle, { name: t(`ds.${role}.name`), desc: t(`ds.${role}.desc`) })

interface Result { before: string; after: string }

const useDirectorStyle = create<Record<string, { busy: boolean; result?: Result; opened?: boolean }>>(() => ({}))

const setTask = (id: string, patch: { busy?: boolean; result?: Result; opened?: boolean }) => useDirectorStyle.setState((s) => ({ [id]: { ...(s[id] ?? { busy: false }), ...patch } }))

function openResult(id: string) {
  selectOnly(id)
  setTask(id, { opened: true })
}

export function DirectorStyleButton({ node }: { node: ReelNode }) {
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null)
  const patch = useReel((s) => s.patch)
  const state = useDirectorStyle((s) => s[node.id])
  const [picking, setPicking] = useState(false)
  const [role, setRole] = useState<string | null>(null)
  const [view, setView] = useState<'after' | 'compare'>('after')
  const busy = !!state?.busy
  const result = state?.opened ? state.result : undefined
  const open = picking || !!result
  const prompt = node.data.prompt.trim()

  const generate = async () => {
    if (!role || busy) return
    const id = node.id
    setTask(id, { busy: true, opened: false })
    try {
      const after = await ask(prompt || t('parity.ds.blank'), systemFor(role))
      setPicking(false)
      setRole(null)
      setView('after')
      const selected = !!nodeById(id)?.selected
      setTask(id, { busy: false, result: { before: prompt, after }, opened: selected })
      if (!selected) toast(t('parity.ds.done'), false, { label: t('pchip.view'), run: () => openResult(id) })
    } catch (e) {
      setTask(id, { busy: false })
      toast(t('parity.ds.failed'), true, agentFix(e))
    }
  }
  const close = () => {
    setPicking(false)
    if (state?.opened) setTask(node.id, { opened: false })
  }
  const fill = () => {
    if (!result) return
    patch(node.id, { prompt: result.after })
    useDirectorStyle.setState({ [node.id]: { busy: false } })
  }

  return (
    <>
      <button
        ref={setAnchor}
        className={`cr-gen-icon${open ? ' is-on' : ''}`}
        title={t('ds.title')}
        aria-busy={busy}
        onClick={() => (open ? close() : state?.result && !busy ? setTask(node.id, { opened: true }) : setPicking(true))}
      >
        {busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconDirection />}
      </button>
      <Popover anchor={anchor} open={open} onClose={close} className="cr-ds">
        <header><IconDirection size={20} /><b>{t('ds.title')}</b></header>
        {result ? (
          <div className="cr-ds-result">
            <nav>
              {(['after', 'compare'] as const).map((v) => <button key={v} className={view === v ? 'is-active' : ''} onClick={() => setView(v)}>{t(`ds.view.${v}`)}</button>)}
            </nav>
            {view === 'compare' && <><small>{t('ds.before')}</small><p className="cr-ds-before">{result.before}</p><small>{t('ds.after')}</small></>}
            <textarea value={result.after} onChange={(e) => setTask(node.id, { result: { ...result, after: e.target.value } })} />
          </div>
        ) : (
          <div className="cr-ds-roles">
            <small>{t('ds.pick')}</small>
            {ROLES.map((r) => (
              <button key={r.key} className={role === r.key ? 'is-active' : ''} disabled={busy} onClick={() => setRole(role === r.key ? null : r.key)}>
                <i style={{ background: r.color }}>{t(`ds.${r.key}.name`).slice(0, 1)}</i>
                <span><b>{t(`ds.${r.key}.name`)}</b><small>{t(`ds.${r.key}.desc`)}</small></span>
              </button>
            ))}
          </div>
        )}
        <footer>
          {result ? (
            <>
              <button className="cr-ds-ghost" onClick={() => { useDirectorStyle.setState({ [node.id]: { busy: false } }); setPicking(true) }}>{t('ds.again')}</button>
              <button className="cr-ds-go" onClick={fill}>{t('ds.fill')}</button>
            </>
          ) : (
            <button className="cr-ds-go" disabled={!role || busy} onClick={() => void generate()}>
              {busy ? <><span className="cr-spinner cr-spinner-sm" />{t('ds.thinking')}</> : t('ds.generate')}
            </button>
          )}
        </footer>
      </Popover>
    </>
  )
}
