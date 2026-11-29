import { useEffect, useRef, useState, type RefObject } from 'react'

import type { ReelNode } from '../../canvas/store'
import { t } from '../../platform/i18n'
import { IconTrash } from '../../ui/icons'
import { Popover } from '../../ui/Popover'
import { attempt, toast } from '../../ui/Toast'
import { addOwn, builtIns, GROUPS, kindFor, loadOwn, markRecent, matching, recentIds, removeOwn, updateOwn, usePromptLibrary, withSeparator, type PromptPreset } from '../promptLibrary'
import { insertAtCaret } from './PromptBox'
import '../../styles/prompt-library.css'

const IconBook = () => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M4 3.5h9.5a2 2 0 012 2v11H6a2 2 0 01-2-2zM4 14.5a2 2 0 012-2h9.5M7.5 6.5h5M7.5 9h3" />
  </svg>
)

type Tab = 'built' | 'own'

function Row({ preset, onPick, onEdit }: { preset: PromptPreset; onPick: () => void; onEdit?: () => void }) {
  return (
    <div className="cr-plib-row">
      <button className="cr-plib-pick" title={preset.text} onClick={onPick}>
        <strong>{preset.name}</strong>
        <span>{preset.text}</span>
      </button>
      {preset.own && (
        <span className="cr-plib-acts">
          <button title={t('plib.edit')} onClick={onEdit}>✎</button>
          <button title={t('plib.delete')} onClick={() => attempt(removeOwn(preset.id))}><IconTrash size={14} /></button>
        </span>
      )}
    </div>
  )
}

function Editor({ preset, onDone }: { preset: PromptPreset; onDone: () => void }) {
  const [name, setName] = useState(preset.name)
  const [text, setText] = useState(preset.text)
  return (
    <form className="cr-plib-edit" onSubmit={(e) => { e.preventDefault(); attempt(updateOwn(preset.id, { name: name.trim() || preset.name, text }).then(onDone)) }}>
      <input value={name} placeholder={t('plib.name')} onChange={(e) => setName(e.target.value)} />
      <textarea value={text} rows={4} onChange={(e) => setText(e.target.value)} />
      <div><button type="button" onClick={onDone}>{t('plib.cancel')}</button><button type="submit" className="is-primary">{t('plib.saveEdit')}</button></div>
    </form>
  )
}

export function PromptLibraryButton({ node, area }: { node: ReelNode; area: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('built')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [naming, setNaming] = useState<string | null>(null)
  const own = usePromptLibrary((s) => s.own)
  const kind = kindFor(node.type)
  useEffect(() => { if (open) attempt(loadOwn()) }, [open])
  const all = [...builtIns(), ...own]
  const recent = recentIds().map((id) => all.find((p) => p.id === id)).filter((p): p is PromptPreset => !!p && matching([p], kind, '').length > 0)
  const list = matching(tab === 'built' ? builtIns() : own, kind, query)
  const pick = (p: PromptPreset) => {
    setOpen(false)
    markRecent(p.id)
    insertAtCaret(node, area.current, withSeparator(node.data.prompt, p.text))
  }
  const saveCurrent = async () => {
    await addOwn(naming ?? '', node.data.prompt, [])
    setNaming(null)
    setTab('own')
    toast(t('plib.saved'))
  }
  return (
    <>
      <button ref={ref} className={`cr-gen-icon${open ? ' is-on' : ''}`} title={t('plib.title')} onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}><IconBook /></button>
      <Popover anchor={ref.current} open={open} onClose={() => { setOpen(false); setEditing(null); setNaming(null) }} className="cr-plib">
        <header className="cr-plib-head">
          {(['built', 'own'] as Tab[]).map((k) => <button key={k} className={tab === k ? 'is-active' : ''} onClick={() => setTab(k)}>{t(`plib.tab.${k}`)}</button>)}
          <input value={query} placeholder={t('plib.search')} onChange={(e) => setQuery(e.target.value)} />
        </header>
        {!query && recent.length > 0 && (
          <section className="cr-plib-recent">
            <small>{t('plib.recent')}</small>
            {recent.map((p) => <button key={p.id} onClick={() => pick(p)}>{p.name}</button>)}
          </section>
        )}
        <div className="cr-plib-list">
          {tab === 'built'
            ? GROUPS.map((g) => {
              const rows = list.filter((p) => p.group === g)
              return rows.length > 0 && (
                <section key={g} className="cr-plib-group">
                  <small>{t(`plib.group.${g}`)}</small>
                  {rows.map((p) => <Row key={p.id} preset={p} onPick={() => pick(p)} />)}
                </section>
              )
            })
            : list.map((p) => (editing === p.id
              ? <Editor key={p.id} preset={p} onDone={() => setEditing(null)} />
              : <Row key={p.id} preset={p} onPick={() => pick(p)} onEdit={() => setEditing(p.id)} />))}
          {!list.length && <p className="cr-plib-empty">{t(tab === 'own' && !query ? 'plib.emptyOwn' : 'plib.none')}</p>}
        </div>
        <footer className="cr-plib-foot">
          {naming === null
            ? <button disabled={!node.data.prompt.trim()} title={node.data.prompt.trim() ? undefined : t('plib.writeFirst')} onClick={() => setNaming('')}>{t('plib.saveCurrent')}</button>
            : (
              <form onSubmit={(e) => { e.preventDefault(); attempt(saveCurrent()) }}>
                <input autoFocus value={naming} placeholder={t('plib.name')} onChange={(e) => setNaming(e.target.value)} />
                <button type="submit" className="is-primary">{t('plib.save')}</button>
              </form>
            )}
        </footer>
      </Popover>
    </>
  )
}
