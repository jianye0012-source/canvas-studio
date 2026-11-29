import { createRoot } from 'react-dom/client'

import { t } from '../platform/i18n'
import { IconClose } from './icons'
import '../styles/common.css'

export const confirmDelete = (name: string) => ask({ title: t('shell.deleteTitle'), message: t('shell.deleteConfirm', name), confirm: t('shell.delete'), danger: true })

interface Ask { title: string; message: string; confirm?: string; cancel?: string; danger?: boolean }

export function ask({ title, message, confirm, cancel, danger }: Ask): Promise<boolean> {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      root.unmount()
      host.remove()
      resolve(ok)
    }
    root.render(
      <div
        className="cr-ask-mask"
        onPointerDown={(e) => { if (e.target === e.currentTarget) done(false) }}
        onKeyDown={(e) => { e.stopPropagation(); if (e.key === 'Escape') done(false) }}
      >
        <div className="cr-ask-dialog" role="alertdialog">
          <header><b>{title}</b><button title={t('ask.cancel')} onClick={() => done(false)}><IconClose size={16} /></button></header>
          <p>{message}</p>
          <footer>
            <button onClick={() => done(false)}>{cancel ?? t('ask.cancel')}</button>
            <button autoFocus className={danger ? 'is-danger' : 'is-primary'} onClick={() => done(true)}>{confirm ?? t('ask.ok')}</button>
          </footer>
        </div>
      </div>,
    )
  })
}
