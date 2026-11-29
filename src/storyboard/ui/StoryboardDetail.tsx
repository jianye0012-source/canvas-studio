import { useRef, useState } from 'react'

import { canGenerate } from '../../generation/generate'
import { t } from '../../platform/i18n'
import { cancel, run } from '../../generation/jobs'
import { isScreenplay, useEditing } from '../../script/screenplay'
import { addToChat, duplicateBoardNode, removeNode, ROLES, tagOf } from '../storyboard'
import { currentOutput, useReel, type NodeOf } from '../../canvas/store'
import { BoardActions } from './BoardActions'
import { Placeholder, Strip } from './BoardItem'
import { IconArrowUp, IconBack, IconChat, IconCheck, IconClose, IconMore, IconPointer, IconStop } from '../../ui/icons'
import '../../styles/script.css'
import { Markdown } from '../../ui/Markdown'
import { Popover } from '../../ui/Popover'
import { RefDrop } from './RefDrop'
import { confirmRegenerate } from '../../script/ui/confirm'

function ShotList({ node }: { node: NodeOf<'script'> }) {
  return (
    <div className="cr-sb-doc cr-sb-shots">
      {node.data.script!.shots.map((s) => (
        <p key={s.id ?? s.number}><b>{s.number}</b><em>{s.duration}s</em><span>{s.plot || t('shots.emptyShot')}</span></p>
      ))}
    </div>
  )
}

interface Props {
  id: string
  onBack: (() => void) | null
  onClose: () => void
  onOpen: (id: string) => void
  onLocate: (id: string) => void
}

export function StoryboardDetail({ id, onBack, onClose, onOpen, onLocate }: Props) {
  const node = useReel((s) => s.nodes.find((n) => n.id === id))
  const patch = useReel((s) => s.patch)
  const more = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  if (!node) return null
  const src = currentOutput(node)
  const act = (fn: () => void) => { setOpen(false); fn() }
  return (
    <section className="cr-sb-panel cr-sb-detail">
      <header>
        {onBack && <button className="cr-sb-icon" title={t('storyboard.back')} onClick={onBack}><IconBack /></button>}
        <h3>{node.data.name}</h3>
        <span className="cr-gen-fill" />
        <button className="cr-sb-icon" title={t('storyboard.addToChat')} onClick={() => addToChat(node.id)}><IconChat size={16} /></button>
        <button className="cr-sb-icon" title={t('storyboard.locate')} onClick={() => onLocate(node.id)}><IconPointer size={16} /></button>
        <button ref={more} className="cr-sb-icon" title={t('storyboard.more')} onClick={() => setOpen(!open)}><IconMore /></button>
        <Popover anchor={more.current} open={open} onClose={() => setOpen(false)} placement="bottom" className="cr-zoom-menu">
          <h6 className="cr-sb-menu-title">{t('storyboard.setKey')}</h6>
          {ROLES.map((r) => (
            <button key={r} className="cr-sb-menu-sub" onClick={() => act(() => patch(node.id, { key: tagOf(node) === r ? false : r }))}>
              {t(`storyboard.role.${r}`)}{tagOf(node) === r && <IconCheck />}
            </button>
          ))}
          <button onClick={() => act(() => duplicateBoardNode(node.id))}>{t('storyboard.duplicate')}</button>
          <button onClick={() => act(() => { removeNode(node.id); onClose() })}>{t('storyboard.delete')}</button>
        </Popover>
        <button className="cr-sb-icon" title={t('storyboard.close')} onClick={onClose}><IconClose size={16} /></button>
      </header>
      <div className="cr-sb-detail-body">
        <div className={`cr-sb-stage cr-sb-stage-${node.type}`}>
          {node.type === 'image' && src && <img src={src} />}
          {node.type === 'video' && src && <video src={src} controls loop playsInline />}
          {node.type === 'audio' && src && <audio src={src} controls />}
          {node.type === 'script' && node.data.script
            ? <ShotList node={node} />
            : (node.type === 'text' || node.type === 'script') && (
              <div className="cr-sb-doc">
                {node.data.text ? <Markdown text={node.data.text} /> : <p className="cr-sb-muted">{t('storyboard.noText')}</p>}
              </div>
            )}
          {!src && node.type !== 'text' && node.type !== 'script' && <Placeholder node={node} />}
        </div>
        {src && <BoardActions key={src} node={node} src={src} onOpen={onOpen} onLocate={onLocate} />}
        <Strip node={node} onOpen={onOpen} />
        {node.data.error && <div className="cr-notice is-error">{node.data.error}</div>}
        {node.type === 'script' && (node.data.script || isScreenplay(node)) && (
          <button className="cr-sb-open" onClick={() => useEditing.setState({ id: node.id })}>
            {t(node.data.script ? 'shots.open' : 'screenplay.openEditor')}
          </button>
        )}
        {!isScreenplay(node) && <RefDrop target={node.id}><div className="cr-sb-prompt">
          <textarea className="cr-gen-prompt" value={node.data.prompt} placeholder={t('storyboard.promptPlaceholder')} onChange={(e) => patch(node.id, { prompt: e.target.value })} />
          <div className="cr-gen-bar">
            <span className="cr-gen-fill" />
            {node.data.job
              ? <button className="cr-gen-go is-running" title={t('gen.stop')} onClick={() => void cancel(node.id)}><IconStop /></button>
              : (
                <button className="cr-gen-go" title={t('storyboard.generate')} disabled={!canGenerate(node)} onClick={() => void confirmRegenerate(node).then((ok) => ok && run(node.id))}>
                  <IconArrowUp />
                </button>
              )}
          </div>
        </div></RefDrop>}
      </div>
    </section>
  )
}
