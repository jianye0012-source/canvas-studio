import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { t } from '../platform/i18n'
import { ErrorBoundary } from './ErrorBoundary'
import { isStaleBuild, useStale } from './stale'

let host: HTMLDivElement
let root: Root
let broken = true
let message = 'settings is undefined'

function Card() {
  if (broken) throw new Error(message)
  return <p>card</p>
}

const button = (label: string) => [...host.querySelectorAll('button')].find((b) => b.textContent === label)!

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })
  vi.spyOn(console, 'error').mockImplementation(() => {})
  host = document.createElement('div')
  document.body.append(host)
  root = createRoot(host)
  broken = true
  message = 'settings is undefined'
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
  vi.restoreAllMocks()
})

describe('ErrorBoundary', () => {
  it('shows an error card instead of blanking and retries', () => {
    act(() => root.render(<main><ErrorBoundary kind="card"><Card /></ErrorBoundary><p>canvas</p></main>))
    expect(host.querySelector('[role=alert]')?.className).toBe('cr-load-failed cr-crash is-card')
    expect(host.textContent).toContain('settings is undefined')
    expect(host.textContent).toContain('canvas')
    broken = false
    act(() => button(t('load.retry')).click())
    expect(host.querySelector('[role=alert]')).toBeNull()
    expect(host.textContent).toBe('cardcanvas')
  })

  it('offers a close action for full-page editors', () => {
    const onClose = vi.fn<() => void>()
    act(() => root.render(<ErrorBoundary kind="overlay" onClose={onClose}><Card /></ErrorBoundary>))
    expect(button(t('crash.reload'))).toBeDefined()
    broken = false
    act(() => button(t('crash.close')).click())
    expect(onClose).toHaveBeenCalledOnce()
    expect(host.textContent).toBe('card')
  })

  it('offers a reload instead of the raw error when a lazy part of a rebuilt app fails to load', () => {
    message = 'Failed to fetch dynamically imported module: http://x/assets/Editor-abc.js'
    act(() => root.render(<ErrorBoundary kind="overlay"><Card /></ErrorBoundary>))
    expect(host.textContent).toContain(t('stale.text'))
    expect(host.textContent).not.toContain('assets/Editor')
    expect(button(t('stale.reload'))).toBeDefined()
    expect(useStale.getState().stale).toBe(true)
    expect(isStaleBuild(new TypeError('Importing a module script failed.'))).toBe(true)
    expect(isStaleBuild(new Error('settings is undefined'))).toBe(false)
  })
})
