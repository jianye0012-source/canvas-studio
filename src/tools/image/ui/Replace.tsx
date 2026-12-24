import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'

import { t } from '../../../platform/i18n'
import { loadHistory, useHistory } from '../../../library/library'
import { recordUploads } from '../../../library/uploads'
import { useReel, type ReelNode } from '../../../canvas/store'
import { pickFiles } from '../../../ui/files'
import { IconClose, KIND_ICONS } from '../../../ui/icons'
import { Menu } from '../../ui/Bar'
import { IconReplace } from '../../ui/icons'

type Media = 'image' | 'video' | 'audio'

export function HistoryPicker({ kind, onPick, onClose }: { kind: Media; onPick: (src: string) => void; onClose: () => void }) {
  const entries = useHistory((s) => s.entries).filter((e) => e.kind === kind)
  useEffect(() => { void loadHistory() }, [])
  return createPortal(
    <div className="cr-dialog-mask" onClick={onClose}>
      <div className="cr-dialog cr-pick-history" onClick={(e) => e.stopPropagation()}>
        <header><b>{t('tb.replace.history')}</b><button onClick={onClose}><IconClose size={16} /></button></header>
        {entries.length === 0 && <div className="cr-side-empty">{t('side.noHistory')}</div>}
        <div className="cr-pick-grid">
          {entries.map((e) => (
            <button key={e.src} title={e.prompt || e.name} onClick={() => onPick(e.src)}>
              {kind === 'video'
                ? <video src={e.src} muted preload="metadata" />
                : kind === 'audio' ? <span className="cr-side-audio"><KIND_ICONS.audio size={20} /><small>{e.name}</small></span> : <img src={e.src} loading="lazy" />}
            </button>
          ))}
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function ReplaceButton({ node }: { node: ReelNode }) {
  const [open, setOpen] = useState(false)
  const [history, setHistory] = useState(false)
  const kind = node.type as Media
  const swap = (src: string, name?: string) => useReel.getState().patch(node.id, { outputs: [src], current: 0, aspect: undefined, genKey: undefined, ...(name ? { name } : {}) })
  const upload = async () => {
    const [picked] = recordUploads(await pickFiles(`${kind}/*`, false))
    if (picked) swap(picked.url, picked.name)
  }
  return (
    <div className="cr-replace nodrag" onPointerLeave={() => setOpen(false)}>
      <button className="cr-replace-btn" title={t('tb.replace.title')} aria-label={t('tb.replace.title')} aria-haspopup="menu" onClick={() => setOpen(!open)}><IconReplace /></button>
      {open && (
        <Menu close={() => setOpen(false)} items={[
          { label: t('tb.replace.upload'), act: () => void upload() },
          { label: t('tb.replace.history'), act: () => setHistory(true) },
        ]} />
      )}
      {history && <HistoryPicker kind={kind} onClose={() => setHistory(false)} onPick={(src) => { setHistory(false); swap(src) }} />}
    </div>
  )
}
