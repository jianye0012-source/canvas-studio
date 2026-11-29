import { useState } from 'react'

import { currentChat, sendMessage, useBot, type Ref } from '../agent/bot'
import { t } from '../platform/i18n'
import { fill } from '../platform/prompt'
import { IconArrowUp, IconClose, IconPlus } from '../ui/icons'
import { pickFiles } from '../ui/files'
import { isSceneEmpty } from './model'
import stage from './prompts/stage.md?raw'
import { useDirector } from './store'

export const stageContext = (nodeId: string) => fill(stage, { node: nodeId })

export function AgentComposer() {
  const nodeId = useDirector((s) => s.nodeId)
  const empty = useDirector((s) => !s.composition || isSceneEmpty(s.composition))
  const busy = useBot(() => !!currentChat()?.busy)
  const [text, setText] = useState('')
  const [refs, setRefs] = useState<Ref[]>([])
  const [sending, setSending] = useState(false)

  const attach = async () => {
    const picked = await pickFiles('image/*', false)
    setRefs(picked.map((p) => ({ id: '', src: p.url, name: p.name, kind: 'image' })))
  }
  const send = async () => {
    if (!nodeId || !text.trim() || sending) return
    setSending(true)
    try {
      await sendMessage(text.trim(), refs, stageContext(nodeId))
      setText('')
      setRefs([])
      useDirector.getState().notify(t('d3t.agentSent'))
    } catch (e) {
      useDirector.getState().notify(e instanceof Error ? e.message : String(e))
    } finally {
      setSending(false)
    }
  }
  return (
    <div className="d3t-composer">
      {refs.map((r) => (
        <span key={r.src} className="d3t-composer-ref">
          <img src={r.src} alt={r.name} />
          <button onClick={() => setRefs([])} aria-label={t('d3t.removeRef')}><IconClose size={10} /></button>
        </span>
      ))}
      {!refs.length && <button className="d3t-composer-add" onClick={() => void attach()} aria-label={t('d3t.addRef')}><IconPlus size={16} /></button>}
      <input value={text} placeholder={t(empty ? 'd3t.composerEmpty' : 'd3t.composerMore')} onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) void send() }} />
      <button className="d3t-composer-send" disabled={!text.trim() || sending || busy} onClick={() => void send()} aria-label={t('d3t.send')}>
        {sending || busy ? <span className="cr-spinner cr-spinner-sm" /> : <IconArrowUp size={16} />}
      </button>
    </div>
  )
}
