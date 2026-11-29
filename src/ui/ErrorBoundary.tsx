import { Component, type ReactNode } from 'react'

import { t } from '../platform/i18n'
import { isStaleBuild, markStale } from './stale'
import '../styles/common.css'

interface Props { children: ReactNode; kind?: 'card' | 'overlay'; onClose?: () => void }

export class ErrorBoundary extends Component<Props, { error: Error | null }> {
  state: { error: Error | null } = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(t('crash.title')) }
  }

  componentDidCatch(error: unknown) {
    if (isStaleBuild(error)) markStale()
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    if (isStaleBuild(error)) {
      return (
        <div className={`cr-load-failed cr-crash${this.props.kind ? ` is-${this.props.kind}` : ''}`} role="alert">
          <p>{t('stale.text')}</p>
          <div className="cr-crash-actions nodrag">
            <button onClick={() => location.reload()}>{t('stale.reload')}</button>
            {this.props.onClose && <button onClick={() => { this.setState({ error: null }); this.props.onClose!() }}>{t('crash.close')}</button>}
          </div>
        </div>
      )
    }
    return (
      <div className={`cr-load-failed cr-crash${this.props.kind ? ` is-${this.props.kind}` : ''}`} role="alert">
        <p>{t('crash.title')}</p>
        <small>{error.message}</small>
        <div className="cr-crash-actions nodrag">
          <button onClick={() => this.setState({ error: null })}>{t('load.retry')}</button>
          <button onClick={() => location.reload()}>{t('crash.reload')}</button>
          {this.props.onClose && <button onClick={() => { this.setState({ error: null }); this.props.onClose!() }}>{t('crash.close')}</button>}
        </div>
      </div>
    )
  }
}
